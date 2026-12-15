/**
 * 出题词源（全局选择，跨所有游戏模式共享）：
 * - all       当前词库全库
 * - favorites 我的收藏（仅当前词库中存在的词）
 * - review    艾宾浩斯到期待复习词（仅当前词库中存在的词）
 * 选择结果持久化到 localStorage；收藏 / 待复习为空或当前关卡词长范围无匹配词时，
 * 取词层自动回退到当前词库全库，保证游戏不会无词可出。
 */

import { ref } from 'vue'
import type { WordSource } from '../types'
import { loadJSON, saveJSON } from './useStorage'
import { favorites } from './useFavorites'
import { nowTick, memory } from './useMemory'
import { hasWord } from '../data/words'
import { currentWordbook } from './useWordbook'

const STORAGE_KEY = 'wordSource'
const SOURCE_IDS: WordSource[] = ['all', 'favorites', 'review']

function normalizeSource(raw: unknown): WordSource {
  return SOURCE_IDS.includes(raw as WordSource) ? (raw as WordSource) : 'all'
}

export const wordSource = ref<WordSource>(normalizeSource(loadJSON<unknown>(STORAGE_KEY, 'all')))

export interface SourceOption {
  id: WordSource
  label: string
  hint: string
}

export const SOURCE_OPTIONS: SourceOption[] = [
  { id: 'all', label: '全库', hint: '当前词库全部单词' },
  { id: 'favorites', label: '我的收藏', hint: '只用收藏过的单词出题' },
  { id: 'review', label: '待复习', hint: '艾宾浩斯记忆到期的单词' },
]

export function setWordSource(source: WordSource): void {
  wordSource.value = normalizeSource(source)
  saveJSON(STORAGE_KEY, wordSource.value)
}

/** 当前词源的词列表（不按词长过滤；收藏 / 待复习只保留当前词库中存在的词） */
export function wordsForSource(source: WordSource = wordSource.value): string[] {
  // 依赖 currentWordbook：切换词库后收藏 / 待复习数量与候选词会跟着更新
  void currentWordbook.value
  if (source === 'favorites') return favorites.value.map((f) => f.word).filter(hasWord)
  if (source === 'review') {
    return memory.value
      .filter((e) => Date.parse(e.dueAt) <= nowTick.value)
      .map((e) => e.word)
      .filter(hasWord)
  }
  return []
}

/**
 * 按词源 + 关卡词长范围取候选池。
 * 返回 null 表示全库；返回 [] 表示该源当前无匹配词（调用方回退全库）。
 */
export function sourceWordPool(
  source: WordSource,
  minLen: number,
  maxLen: number,
): string[] | null {
  if (source === 'all') return null
  const lo = Math.min(minLen, maxLen)
  const hi = Math.max(minLen, maxLen)
  return wordsForSource(source).filter((w) => w.length >= lo && w.length <= hi)
}
