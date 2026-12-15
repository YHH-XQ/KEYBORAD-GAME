/**
 * 单词收藏（跨模式词源）：
 * - 内存响应式为唯一事实源，变更即时写 localStorage 并异步推送服务端；
 * - 登录/启动时由服务端档案覆盖；离线时使用本地缓存。
 */

import { ref } from 'vue'
import type { FavoriteWord } from '../types'
import { loadJSON, saveJSON } from './useStorage'
import { putFavorites } from '../services/api'
import { authToken, currentUser, offline } from './useAuth'

const STORAGE_KEY = 'favorites'
const MAX_FAVORITES = 3000
const WORD_RE = /^[a-z]+$/

function normWord(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && Number.isFinite(Date.parse(v))
}

/** 校验/清洗收藏列表：小写纯字母、按 word 去重、保序 */
export function normalizeFavorites(raw: unknown): FavoriteWord[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: FavoriteWord[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const rec = item as Record<string, unknown>
    const word = normWord(rec.word)
    if (!word || !WORD_RE.test(word) || seen.has(word)) continue
    seen.add(word)
    out.push({
      word,
      meaning: typeof rec.meaning === 'string' ? rec.meaning.slice(0, 200) : '',
      addedAt: isIsoDate(rec.addedAt) ? rec.addedAt : new Date().toISOString(),
    })
    if (out.length >= MAX_FAVORITES) break
  }
  return out
}

export const favorites = ref<FavoriteWord[]>(
  normalizeFavorites(loadJSON<unknown>(STORAGE_KEY, [])),
)

function persist(): void {
  saveJSON(STORAGE_KEY, favorites.value)
}

function pushRemote(): void {
  const user = currentUser.value
  const token = authToken.value
  if (offline.value || !user || !token) return
  putFavorites(user.id, favorites.value, token).catch((err) => {
    console.warn('[favorites] 同步收藏失败（本地已保存）', err)
  })
}

export function isFavorite(word: string): boolean {
  const key = word.toLowerCase()
  return favorites.value.some((f) => f.word === key)
}

/** 收藏一个词（已收藏则更新释义但不重复添加） */
export function addFavorite(word: string, meaning = ''): void {
  const key = normWord(word)
  if (!key || !WORD_RE.test(key)) return
  const existing = favorites.value.find((f) => f.word === key)
  if (existing) {
    if (meaning) existing.meaning = meaning
  } else {
    favorites.value.push({ word: key, meaning, addedAt: new Date().toISOString() })
    if (favorites.value.length > MAX_FAVORITES) {
      favorites.value.splice(0, favorites.value.length - MAX_FAVORITES)
    }
  }
  persist()
  pushRemote()
}

export function removeFavorite(word: string): void {
  const key = word.toLowerCase()
  const next = favorites.value.filter((f) => f.word !== key)
  if (next.length === favorites.value.length) return
  favorites.value = next
  persist()
  pushRemote()
}

/** 切换收藏状态，返回切换后是否为已收藏 */
export function toggleFavorite(word: string, meaning = ''): boolean {
  if (isFavorite(word)) {
    removeFavorite(word)
    return false
  }
  addFavorite(word, meaning)
  return true
}

/**
 * 登录后：服务端档案为权威，直接覆盖本地缓存。
 * 不做本地合并，避免同一浏览器切换玩家时把上一个账号的收藏带到新账号。
 */
export function hydrateFavorites(remote: FavoriteWord[]): void {
  favorites.value = normalizeFavorites(remote)
  persist()
}

/** 离线启动 / 切换用户时从本地缓存重载 */
export function loadLocalFavorites(): void {
  favorites.value = normalizeFavorites(loadJSON<unknown>(STORAGE_KEY, []))
}

/** 按词长过滤后的收藏词池（空数组由取词层回退全库） */
export function favoriteWordPool(minLen: number, maxLen: number): string[] {
  const lo = Math.min(minLen, maxLen)
  const hi = Math.max(minLen, maxLen)
  return favorites.value.map((f) => f.word).filter((w) => w.length >= lo && w.length <= hi)
}
