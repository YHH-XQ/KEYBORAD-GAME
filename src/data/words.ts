/**
 * 词库取词逻辑 — 词源为 CET6 词表（cet6-words.ts，由 scripts/build-cet6.mjs 生成）。
 * 按实际词长 3~10 分桶供关卡难度取词；中文释义查询用 meaningOf。
 */

import { VOCAB } from './cet6-words'

export { meaningOf } from './cet6-words'

const LEN_MIN = 3
const LEN_MAX = 10

// 按实际词长分桶（3~10）
const BY_LEN: string[][] = []
for (const { word } of VOCAB) {
  if (word.length < LEN_MIN || word.length > LEN_MAX) continue
  ;(BY_LEN[word.length] ??= []).push(word)
}

// 范围池缓存（关卡词长范围固定，命中率极高）
const poolCache = new Map<string, string[]>()

function poolFor(lo: number, hi: number): string[] {
  const key = lo + '-' + hi
  let pool = poolCache.get(key)
  if (!pool) {
    pool = []
    for (let len = lo; len <= hi; len++) {
      if (BY_LEN[len]) pool = pool.concat(BY_LEN[len])
    }
    poolCache.set(key, pool)
  }
  return pool
}

/**
 * 从 [minLen, maxLen] 范围内随机取一个词，避开 recent 中的近期用词。
 * 连续 12 次都撞上 recent 时直接采用；recent 超 40 时裁到 30。
 */
export function pickWord(minLen: number, maxLen: number, recent?: Set<string>): string {
  const lo = Math.max(LEN_MIN, Math.min(minLen, maxLen))
  const hi = Math.min(LEN_MAX, Math.max(minLen, maxLen))
  const pool = poolFor(lo, hi)
  if (pool.length === 0) return VOCAB[Math.floor(Math.random() * VOCAB.length)].word

  let word = pool[0]
  for (let attempt = 0; attempt < 12; attempt++) {
    word = pool[Math.floor(Math.random() * pool.length)]
    if (!recent || !recent.has(word)) break
  }
  recent?.add(word)
  // 控制 recent 体积（Set 保持插入序，删除最早插入的词）
  if (recent && recent.size > 40) {
    const arr = [...recent]
    for (let i = 0; i < arr.length - 30; i++) recent.delete(arr[i])
  }
  return word
}

/** 预生成 n 个词（单词模式预览队列用） */
export function getRandomWords(
  n: number,
  minLen: number,
  maxLen: number,
  recent?: Set<string>,
): string[] {
  const out: string[] = []
  for (let i = 0; i < n; i++) out.push(pickWord(minLen, maxLen, recent))
  return out
}

/** 射击模式生成：尽量避免与存活敌人首字母相同（最多重试 5 次） */
export function pickDistinctWord(
  minLen: number,
  maxLen: number,
  recent: Set<string>,
  aliveFirstLetters: Set<string>,
): string {
  for (let i = 0; i < 5; i++) {
    const w = pickWord(minLen, maxLen, recent)
    if (!aliveFirstLetters.has(w[0])) return w
    recent.delete(w) // 不满意则不占用 recent 名额
  }
  return pickWord(minLen, maxLen, recent)
}
