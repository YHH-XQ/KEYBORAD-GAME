import { reactive } from 'vue'
import type { BestRecord, GameMode } from '../types'
import { EMPTY_BEST } from '../types'
import { loadJSON, saveJSON } from './useStorage'
import { pushBest } from '../services/api'
import { authToken, currentUser, offline } from './useAuth'

/**
 * 最高纪录：内存响应式态为唯一事实源。
 * - 启动时从服务端（或离线时 localStorage）注入；
 * - 提交时内存即时判定，异步推送服务端 + 写本地缓存兜底。
 * 服务端同样做 max 合并，多浏览器并发提交不会互相覆盖丢分。
 */

const bests = reactive<Record<GameMode, BestRecord>>({
  word: { ...EMPTY_BEST },
  study: { ...EMPTY_BEST },
  meaning: { ...EMPTY_BEST },
  shooting: { ...EMPTY_BEST },
})

const STORAGE_KEY: Record<GameMode, string> = {
  word: 'best.word',
  study: 'best.study',
  meaning: 'best.meaning',
  shooting: 'best.shooting',
}

function keyFor(mode: GameMode) {
  return STORAGE_KEY[mode]
}

export function getBest(mode: GameMode): BestRecord {
  return bests[mode]
}

/** 离线降级：从 localStorage 恢复（兼容旧版本数据） */
export function loadLocalScores(): void {
  bests.word = loadJSON<BestRecord>(keyFor('word'), { ...EMPTY_BEST })
  bests.study = loadJSON<BestRecord>(keyFor('study'), { ...EMPTY_BEST })
  bests.meaning = loadJSON<BestRecord>(keyFor('meaning'), { ...EMPTY_BEST })
  bests.shooting = loadJSON<BestRecord>(keyFor('shooting'), { ...EMPTY_BEST })
}

/** 登录后：用服务端档案覆盖内存与本地缓存 */
export function hydrateScores(best: Record<GameMode, BestRecord>): void {
  bests.word = { ...EMPTY_BEST, ...best.word }
  bests.study = { ...EMPTY_BEST, ...best.study }
  bests.meaning = { ...EMPTY_BEST, ...best.meaning }
  bests.shooting = { ...EMPTY_BEST, ...best.shooting }
  saveJSON(keyFor('word'), bests.word)
  saveJSON(keyFor('study'), bests.study)
  saveJSON(keyFor('meaning'), bests.meaning)
  saveJSON(keyFor('shooting'), bests.shooting)
}

function persistLocal(mode: GameMode): void {
  saveJSON(keyFor(mode), bests[mode])
}

function pushRemote(mode: GameMode, rec: BestRecord): void {
  const user = currentUser.value
  const token = authToken.value
  if (offline.value || !user || !token) return
  pushBest(user.id, mode, rec, token).catch((err) => {
    console.warn('[scores] 同步最高纪录失败（本地缓存已兜底）', err)
  })
}

/**
 * 提交一局成绩。分数为主、最高关卡为次；WPM/准确率取更高者作展示参考。
 * 返回 true 表示刷新纪录。
 */
export function submitRun(mode: GameMode, rec: BestRecord): boolean {
  const cur = bests[mode]
  const better =
    rec.score > cur.score || (rec.score === cur.score && rec.level > cur.level)
  if (!better) return false
  bests[mode] = {
    score: Math.max(rec.score, cur.score),
    level: Math.max(rec.level, cur.level),
    wpm: Math.max(rec.wpm, cur.wpm),
    accuracy: rec.accuracy,
    date: rec.date,
  }
  persistLocal(mode)
  pushRemote(mode, bests[mode])
  return true
}
