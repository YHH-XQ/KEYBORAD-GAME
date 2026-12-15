/**
 * 短语例句服务（按当前词库按需加载）：
 * 数据源 public/data/wordbooks/<id>.phrases.json：{ word: [[phrase, translation], ...] }
 * 加载前 phrasesOf 返回 []，加载失败静默降级（不影响核心玩法）。
 */

import { ref } from 'vue'
import { currentWordbook } from '../composables/useWordbook'

export interface PhraseEntry {
  phrase: string
  translation: string
}

/** 加载状态版本号：自增驱动依赖 phrasesOf 的 computed 重算 */
const version = ref(0)

const cache = new Map<string, Map<string, PhraseEntry[]>>()
const pending = new Map<string, Promise<void>>()
/** 短语缓存上限（LRU）：只保留最近打开过的 2 本词库的短语，避免逛遍所有词库后常驻内存过大 */
const MAX_PHRASE_BOOKS = 2

export function ensurePhrases(): Promise<void> {
  const id = currentWordbook.value
  const cached = cache.get(id)
  if (cached) {
    // 命中缓存也刷新 LRU 次序
    cache.delete(id)
    cache.set(id, cached)
    return Promise.resolve()
  }
  let p = pending.get(id)
  if (!p) {
    p = fetch(`/data/wordbooks/${encodeURIComponent(id)}.phrases.json`, { cache: 'force-cache' })
      .then((res) => {
        // 某些词库可能没有短语文件：按空数据降级
        if (res.status === 404) return {}
        if (!res.ok) throw new Error(`phrases ${id} → ${res.status}`)
        return res.json()
      })
      .then((data: unknown) => {
        const map = new Map<string, PhraseEntry[]>()
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          for (const [word, list] of Object.entries(data as Record<string, unknown>)) {
            if (!Array.isArray(list)) continue
            const out: PhraseEntry[] = []
            for (const item of list) {
              if (!Array.isArray(item)) continue
              const [phrase, translation] = item
              if (typeof phrase === 'string' && typeof translation === 'string') {
                out.push({ phrase, translation })
              }
            }
            if (out.length) map.set(word.toLowerCase(), out)
          }
        }
        cache.delete(id)
        cache.set(id, map)
        for (const key of cache.keys()) {
          if (cache.size <= MAX_PHRASE_BOOKS) break
          if (key !== id) cache.delete(key)
        }
        if (currentWordbook.value === id) version.value++
      })
      .catch((err) => {
        console.warn('[phrases] 短语数据加载失败（例句功能降级）', err)
      })
      .finally(() => pending.delete(id))
    pending.set(id, p)
  }
  return p
}

/** 查询某词的短语例句（当前词库；未加载完成时返回 []；在 computed 中调用会跟踪加载完成） */
export function phrasesOf(word: string): PhraseEntry[] {
  void version.value
  return cache.get(currentWordbook.value)?.get(word.toLowerCase()) ?? []
}
