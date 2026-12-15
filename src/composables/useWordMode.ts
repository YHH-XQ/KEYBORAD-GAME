import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { LevelConfig, ModeEngine, WordSource } from '../types'
import { pickAnyWord, getRandomWordsFrom, meaningOf } from '../data/words'
import { createEngineBase } from './engineBase'
import { computeWordPoints } from './useScore'
import { sfx } from './useAudio'
import { sourceWordPool } from './useWordSource'
import { recordReview } from './useMemory'

/**
 * 单词闯关引擎：逐字母输入当前单词，配额 + 总时限。
 * @param source 出题词源（全库 / 收藏 / 待复习）
 */
export function useWordMode(source: WordSource = 'all'): ModeEngine & {
  currentWord: Ref<string>
  typedLen: Ref<number>
  /** 当前单词的中文释义 */
  currentMeaning: ComputedRef<string>
  /** 错误闪红触发器（递增计数驱动动画） */
  errorFlash: Ref<number>
  /** 最近一次按错的键 */
  wrongKey: Ref<string>
  /** 接下来 3 个预览词 */
  preview: Ref<string[]>
  countdownLeft: Ref<number>
  lastClear: { level: number; base: number; timeBonus: number }
} {
  const base = createEngineBase('word')

  const currentWord = ref('')
  const typedLen = ref(0)
  const errorFlash = ref(0)
  const wrongKey = ref('')
  const preview = ref<string[]>([])
  const recent = new Set<string>()
  /** 本关词源候选池（null = 全库） */
  let levelPool: string[] | null = null

  let mistakesInWord = 0
  /** 单词完成后的短暂展示（秒），<0 表示无 */
  let wordDoneDelay = -1

  const nextKey: ComputedRef<string> = computed(() =>
    wordDoneDelay >= 0 ? '' : currentWord.value[typedLen.value] ?? '',
  )

  const currentMeaning: ComputedRef<string> = computed(() => meaningOf(currentWord.value))

  function fillQueue(cfg: LevelConfig) {
    levelPool = sourceWordPool(source, cfg.wordLenMin, cfg.wordLenMax)
    preview.value = getRandomWordsFrom(3, levelPool, cfg.wordLenMin, cfg.wordLenMax, recent)
    currentWord.value = pickAnyWord(levelPool, cfg.wordLenMin, cfg.wordLenMax, recent)
    typedLen.value = 0
    mistakesInWord = 0
  }

  function nextWord() {
    const cfg = base.levelConfig.value
    currentWord.value =
      preview.value.shift() ?? pickAnyWord(levelPool, cfg.wordLenMin, cfg.wordLenMax, recent)
    preview.value.push(pickAnyWord(levelPool, cfg.wordLenMin, cfg.wordLenMax, recent))
    typedLen.value = 0
    mistakesInWord = 0
  }

  function start(level = 1) {
    base.hud.score = 0
    base.setCombo(0)
    base.beginLevel(level, fillQueue)
  }

  function handleKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (base.status.value === 'playing') base.status.value = 'paused'
      else if (base.status.value === 'paused') base.status.value = 'playing'
      return
    }
    if (e.key === 'Enter') {
      if (base.status.value === 'levelClear') {
        base.beginLevel(base.hud.level + 1, fillQueue)
      }
      return
    }
    if (base.status.value !== 'playing' || wordDoneDelay >= 0) return

    const key = e.key.toLowerCase()
    if (!/^[a-z]$/.test(key)) return

    const expected = currentWord.value[typedLen.value]
    if (key === expected) {
      base.onCorrectKey()
      typedLen.value++
      if (typedLen.value >= currentWord.value.length) {
        // 单词完成
        const pts = computeWordPoints(currentWord.value, mistakesInWord, base.hud.combo)
        base.addScore(pts)
        base.hud.quotaDone++
        // 顺带更新艾宾浩斯记忆（无错 = 记住，有错 = 回到 5 分钟后重学）
        recordReview(currentWord.value, currentMeaning.value, mistakesInWord === 0)
        sfx.wordDone()
        wordDoneDelay = 0.25
        if (base.hud.quotaDone >= base.hud.quotaTotal) {
          wordDoneDelay = -1
          base.levelClearNow()
        }
      }
    } else {
      base.onWrongKey()
      mistakesInWord++
      wrongKey.value = key
      errorFlash.value++
    }
  }

  function tick(dt: number) {
    base.tickBase(dt, (dt2) => {
      if (wordDoneDelay >= 0) {
        wordDoneDelay -= dt2
        if (wordDoneDelay < 0) {
          wordDoneDelay = -1
          nextWord()
        }
      }
    })
  }

  function destroy() {
    /* 无需清理（无全局监听） */
  }

  return {
    status: base.status,
    hud: base.hud,
    nextKey,
    start,
    handleKey,
    tick,
    destroy,
    getRunRecord: base.getRunRecord,
    currentWord,
    typedLen,
    currentMeaning,
    errorFlash,
    wrongKey,
    preview,
    countdownLeft: base.countdownLeft,
    lastClear: base.lastClear,
  }
}
