/**
 * 词库切换状态（全局单例，设备级持久化到 localStorage）：
 * - 记录当前词库 id（校验清单，失效时回退默认词库）；
 * - 启动时加载当前词库数据（失败回退默认词库；默认也失败则抛错由启动页重试）；
 * - 切换词库：先异步加载目标词库数据，成功后再切换并持久化，失败保留原词库并提示。
 */

import { computed, ref } from 'vue'
import { loadWordbook } from '../data/words'
import {
  DEFAULT_WORDBOOK,
  WORDBOOKS,
  getWordbookMeta,
  type WordbookMeta,
} from '../data/wordbooks'
import { loadJSON, saveJSON } from './useStorage'

const STORAGE_KEY = 'wordbook'

function normalizeId(raw: unknown): string {
  return typeof raw === 'string' && getWordbookMeta(raw) ? raw : DEFAULT_WORDBOOK
}

/** 当前激活的词库 id */
export const currentWordbook = ref<string>(normalizeId(loadJSON<unknown>(STORAGE_KEY, DEFAULT_WORDBOOK)))
/** 是否正在加载目标词库（切换期间禁用按钮） */
export const wordbookLoading = ref(false)
/** 启动词库是否已加载完成（未完成前不进入选关/玩法页，避免空词表与词源计数误判） */
export const wordbookReady = ref(false)
/** 切换失败提示（成功或再次切换时清空） */
export const wordbookError = ref('')

export const currentWordbookMeta = computed<WordbookMeta>(
  () => getWordbookMeta(currentWordbook.value) ?? WORDBOOKS[0],
)

/** 应用启动：加载当前词库；记住的词库失效时回退默认词库 */
export async function bootWordbook(): Promise<void> {
  wordbookError.value = ''
  try {
    await loadWordbook(currentWordbook.value)
    wordbookReady.value = true
  } catch (err) {
    if (currentWordbook.value !== DEFAULT_WORDBOOK) {
      console.warn('[wordbook] 加载记住的词库失败，回退默认词库', err)
      currentWordbook.value = DEFAULT_WORDBOOK
      saveJSON(STORAGE_KEY, DEFAULT_WORDBOOK)
      await loadWordbook(DEFAULT_WORDBOOK)
      wordbookReady.value = true
      return
    }
    throw err
  }
}

/** 切换词库；返回是否切换成功 */
export async function switchWordbook(id: string): Promise<boolean> {
  if (id === currentWordbook.value) return true
  if (wordbookLoading.value) return false
  if (!getWordbookMeta(id)) return false
  wordbookLoading.value = true
  wordbookError.value = ''
  try {
    await loadWordbook(id)
    currentWordbook.value = id
    saveJSON(STORAGE_KEY, id)
    return true
  } catch (err) {
    console.warn('[wordbook] 切换词库失败', err)
    wordbookError.value = '词库加载失败，请重试'
    return false
  } finally {
    wordbookLoading.value = false
  }
}
