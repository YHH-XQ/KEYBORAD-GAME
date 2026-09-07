/**
 * 短语例句服务（背单词模块增强功能）：
 * 按需 fetch public/data/CET6.json（原始数据原样保留，含 phrases），
 * 加载前 phrasesOf 返回空数组，加载失败静默降级（不影响核心玩法）。
 */

import { ref } from 'vue'

export interface PhraseEntry {
  phrase: string
  translation: string
}

/** 加载状态版本号：自增驱动依赖 phrasesOf 的 computed 重算 */
const version = ref(0)

let cache: Map<string, PhraseEntry[]> | null = null
let pending: Promise<void> | null = null

export async function ensurePhrases(): Promise<void> {
  if (cache) return
  if (pending) return pending
  pending = fetch('/data/CET6.json', { cache: 'force-cache' })
    .then((res) => {
      if (!res.ok) throw new Error(`CET6.json → ${res.status}`)
      return res.json()
    })
    .then((rows: unknown) => {
      const map = new Map<string, PhraseEntry[]>()
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const word = (row as { word?: unknown })?.word
          const phrases = (row as { phrases?: unknown })?.phrases
          if (typeof word !== 'string' || !Array.isArray(phrases)) continue
          const list: PhraseEntry[] = []
          for (const p of phrases) {
            const phrase = (p as { phrase?: unknown })?.phrase
            const translation = (p as { translation?: unknown })?.translation
            if (typeof phrase === 'string' && typeof translation === 'string') {
              list.push({ phrase, translation })
            }
          }
          if (list.length) map.set(word.toLowerCase(), list)
        }
      }
      cache = map
      version.value++
    })
    .catch((err) => {
      console.warn('[phrases] 短语数据加载失败（例句功能降级）', err)
    })
  return pending
}

/** 查询某词的短语例句（未加载完成时返回 []；在 computed 中调用会跟踪加载完成） */
export function phrasesOf(word: string): PhraseEntry[] {
  void version.value
  return cache?.get(word.toLowerCase()) ?? []
}
