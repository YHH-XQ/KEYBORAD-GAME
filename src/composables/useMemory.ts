/**
 * 艾宾浩斯记忆调度：
 * - 每个词一条记忆条目，记录连续答对轮次（stage）与下次复习时间；
 * - 答对推进一级间隔，答错回到第一级（5 分钟）；
 * - 复习间隔采用经典艾宾浩斯曲线：5分 / 30分 / 12时 / 1天 / 2天 / 4天 / 7天 / 15天 / 30天 / 60天；
 * - 数据本地缓存 + 服务端同步，供各模式以「待复习」为词源出题。
 */

import { computed, ref } from 'vue'
import type { MemoryEntry } from '../types'
import { loadJSON, saveJSON } from './useStorage'
import { pushMemory } from '../services/api'
import { authToken, currentUser, offline } from './useAuth'

const STORAGE_KEY = 'memory'
const MAX_MEMORY = 4000
const WORD_RE = /^[a-z]+$/

/** 艾宾浩斯复习间隔（毫秒） */
export const REVIEW_INTERVALS = [
  5 * 60 * 1000,
  30 * 60 * 1000,
  12 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  2 * 24 * 60 * 60 * 1000,
  4 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  15 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000,
  60 * 24 * 60 * 60 * 1000,
]

/** 间隔的可读标签（与 REVIEW_INTERVALS 一一对应） */
export const REVIEW_INTERVAL_LABELS = [
  '5 分钟',
  '30 分钟',
  '12 小时',
  '1 天',
  '2 天',
  '4 天',
  '7 天',
  '15 天',
  '30 天',
  '60 天',
]

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && Number.isFinite(Date.parse(v))
}

function normWord(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

function clampStage(raw: unknown): number {
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) return 0
  return Math.min(REVIEW_INTERVALS.length, Math.max(0, n))
}

function normEntry(raw: unknown): MemoryEntry | null {
  if (typeof raw !== 'object' || raw === null) return null
  const rec = raw as Record<string, unknown>
  const word = normWord(rec.word)
  if (!word || !WORD_RE.test(word)) return null
  const now = new Date().toISOString()
  return {
    word,
    meaning: typeof rec.meaning === 'string' ? rec.meaning.slice(0, 200) : '',
    stage: clampStage(rec.stage),
    dueAt: isIsoDate(rec.dueAt) ? rec.dueAt : now,
    lastReview: isIsoDate(rec.lastReview) ? rec.lastReview : now,
    lapses: Math.min(9999, Math.max(0, Math.round(Number(rec.lapses)) || 0)),
  }
}

/** 校验/清洗记忆列表：按 word 去重，同词保留 lastReview 更晚的一条 */
export function normalizeMemory(raw: unknown): MemoryEntry[] {
  if (!Array.isArray(raw)) return []
  const byWord = new Map<string, MemoryEntry>()
  for (const item of raw) {
    const entry = normEntry(item)
    if (!entry) continue
    const prev = byWord.get(entry.word)
    if (!prev || Date.parse(entry.lastReview) >= Date.parse(prev.lastReview)) {
      byWord.set(entry.word, entry)
    }
  }
  return [...byWord.values()].slice(0, MAX_MEMORY)
}

export const memory = ref<MemoryEntry[]>(normalizeMemory(loadJSON<unknown>(STORAGE_KEY, [])))

/** 时间心跳：让 dueCount / 待复习词池随时间推进（30 秒一次） */
export const nowTick = ref(Date.now())
if (typeof window !== 'undefined') {
  window.setInterval(() => {
    nowTick.value = Date.now()
  }, 30_000)
}

function dueAtMs(e: MemoryEntry): number {
  return Date.parse(e.dueAt)
}

/** 现在到期的待复习词数 */
export const dueCount = computed(
  () => memory.value.filter((e) => dueAtMs(e) <= nowTick.value).length,
)

/** 已进入记忆库的词数 */
export const learnedCount = computed(() => memory.value.length)

/** 到期词列表（可按词长过滤） */
export function dueWords(minLen = 0, maxLen = 999): MemoryEntry[] {
  const lo = Math.min(minLen, maxLen)
  const hi = Math.max(minLen, maxLen)
  return memory.value.filter(
    (e) => dueAtMs(e) <= nowTick.value && e.word.length >= lo && e.word.length <= hi,
  )
}

let pushTimer: number | undefined

function persistAndPush(): void {
  saveJSON(STORAGE_KEY, memory.value)
  if (offline.value || !currentUser.value) return
  if (typeof window !== 'undefined') {
    window.clearTimeout(pushTimer)
    pushTimer = window.setTimeout(() => {
      const user = currentUser.value
      const token = authToken.value
      if (!user || !token || offline.value) return
      pushMemory(user.id, memory.value, token).catch((err) => {
        console.warn('[memory] 同步记忆进度失败（本地已保存）', err)
      })
    }, 400)
  }
}

/**
 * 记录一次复习结果。
 * 答对：stage +1，下次间隔取推进后的档位；答错：回到 stage 0，5 分钟后重学。
 */
export function recordReview(word: string, meaning: string, success: boolean): void {
  const key = normWord(word)
  if (!key || !WORD_RE.test(key)) return
  const now = Date.now()
  const iso = new Date(now).toISOString()
  let entry = memory.value.find((e) => e.word === key)
  if (!entry) {
    if (memory.value.length >= MAX_MEMORY) memory.value.splice(0, memory.value.length - MAX_MEMORY + 1)
    entry = { word: key, meaning, stage: 0, dueAt: iso, lastReview: iso, lapses: 0 }
    memory.value.push(entry)
  }

  if (success) {
    entry.stage = Math.min(entry.stage + 1, REVIEW_INTERVALS.length)
    const interval = REVIEW_INTERVALS[entry.stage - 1]
    entry.dueAt = new Date(now + interval).toISOString()
  } else {
    entry.stage = 0
    entry.lapses++
    entry.dueAt = new Date(now + REVIEW_INTERVALS[0]).toISOString()
  }
  if (meaning) entry.meaning = meaning
  entry.lastReview = iso

  persistAndPush()
}

/**
 * 登录后：服务端档案为权威，直接覆盖本地缓存。
 * 不做本地合并，避免同一浏览器切换玩家时把上一个账号的记忆进度带到新账号。
 */
export function hydrateMemory(remote: MemoryEntry[]): void {
  memory.value = normalizeMemory(remote)
  saveJSON(STORAGE_KEY, memory.value)
}

/** 离线启动 / 切换用户时从本地缓存重载 */
export function loadLocalMemory(): void {
  memory.value = normalizeMemory(loadJSON<unknown>(STORAGE_KEY, []))
}

/** 当前条目的记忆等级文案（0 = 新学/待重学） */
export function memoryLevelLabel(entry: MemoryEntry): string {
  if (entry.stage <= 0) return '待重学'
  return `记忆 Lv.${entry.stage} · 下次 ${REVIEW_INTERVAL_LABELS[entry.stage - 1]}`
}
