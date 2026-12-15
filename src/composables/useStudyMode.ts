import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { GameMode, LevelConfig, ModeEngine, StudyMissed, StudyStyle, WordSource } from '../types'
import { pickAnyWord, meaningOf, buildMeaningOptions } from '../data/words'
import { createEngineBase } from './engineBase'
import { computeWordPoints } from './useScore'
import { sfx } from './useAudio'
import { sourceWordPool } from './useWordSource'
import { recordReview } from './useMemory'

/**
 * 背单词闯关引擎（复用关卡基座：倒计时/配额/时限/连击/时间奖励）：
 * - dictation 默写：只见中文释义，逐字母默写；首字母默认提示，连错 2 次自动多亮一个；
 *   虚拟键盘不亮 next 键（防止照抄）
 * - copy 抄写：单词 + 释义照打（键盘高亮照常）
 * - quiz 选择：看单词四选一中文释义（1-4 键或点击），答对进配额，答错清连击换题记错词
 */

export interface QuizState {
  /** 4 个释义选项 */
  options: string[]
  /** 正确项下标 */
  correct: number
  /** 已选项下标（-1 = 未作答） */
  picked: number
  /** 英译中答错后停留在当前题，等待用户看完例句并确认 */
  reviewPending: boolean
}

export function useStudyMode(
  style: StudyStyle,
  source: WordSource = 'all',
  /** 结算归属的模式：背单词闯关='study'；独立英译中模式='meaning'（固定 quiz 玩法） */
  mode: GameMode = 'study',
): ModeEngine & {
  /** 玩法标识（展示层用） */
  styleName: StudyStyle
  /** 当前题目单词 */
  currentWord: ComputedRef<string>
  /** 当前单词的中文释义 */
  currentMeaning: ComputedRef<string>
  typedLen: Ref<number>
  /** 默写模式可见的提示字母数（含首字母） */
  reveal: Ref<number>
  /** 预览条（dictation = 后续释义，copy = 后续单词，quiz = 空） */
  preview: ComputedRef<string[]>
  /** quiz 当前题目状态（非 quiz 恒 null） */
  quiz: Ref<QuizState | null>
  /** 本局错词本（去重） */
  missedWords: Ref<StudyMissed[]>
  countdownLeft: Ref<number>
  lastClear: { level: number; base: number; timeBonus: number }
  /** quiz 用：点击选择选项 */
  pickOption: (i: number) => void
  /** 英译中答错复盘：确认已看完例句，进入下一题并恢复计时 */
  confirmReview: () => void
} {
  const base = createEngineBase(mode)
  /** 英译中：答错后停留当前题、暂停读秒并自动展开例句，确认后才换题 */
  const pauseOnWrong = mode === 'meaning' && style === 'quiz'

  const current = ref({ word: '', meaning: '' })
  const typedLen = ref(0)
  const reveal = ref(1)
  const errorFlash = ref(0)
  const wrongKey = ref('')
  const quiz = ref<QuizState | null>(null)
  const missedWords = ref<StudyMissed[]>([])
  const missedSeen = new Set<string>()
  const recent = new Set<string>()
  /** 本关词源候选池（null = 全库） */
  let levelPool: string[] | null = null

  /** 待展示队列（当前词之后的 3 个词） */
  const queue = ref<{ word: string; meaning: string }[]>([])

  let mistakesInWord = 0
  /** 词完成/答题后的短暂展示（秒），<0 表示无 */
  let wordDoneDelay = -1

  const currentWord: ComputedRef<string> = computed(() => current.value.word)
  const currentMeaning: ComputedRef<string> = computed(() => current.value.meaning)

  const preview: ComputedRef<string[]> = computed(() =>
    queue.value.map((q) => (style === 'dictation' ? q.meaning : q.word)),
  )

  const nextKey: ComputedRef<string> = computed(() => {
    if (style === 'quiz' || wordDoneDelay >= 0) return ''
    // 默写不亮键盘（否则照抄提示键即可），抄写正常高亮
    return style === 'copy' ? current.value.word[typedLen.value] ?? '' : ''
  })

  function takeWord(cfg: LevelConfig): { word: string; meaning: string } {
    const w = pickAnyWord(levelPool, cfg.wordLenMin, cfg.wordLenMax, recent)
    return { word: w, meaning: meaningOf(w) }
  }

  function makeQuiz(cfg: LevelConfig): void {
    const item = takeWord(cfg)
    const options = buildMeaningOptions(item.meaning)
    quiz.value = {
      options,
      correct: options.indexOf(item.meaning),
      picked: -1,
      reviewPending: false,
    }
    current.value = item
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function advanceWord(cfg: LevelConfig): void {
    current.value = queue.value.shift() ?? takeWord(cfg)
    queue.value.push(takeWord(cfg))
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function fillQueue(cfg: LevelConfig): void {
    missedSeen.clear()
    missedWords.value = []
    levelPool = sourceWordPool(source, cfg.wordLenMin, cfg.wordLenMax)
    if (style === 'quiz') {
      makeQuiz(cfg)
      return
    }
    current.value = takeWord(cfg)
    queue.value = [takeWord(cfg), takeWord(cfg), takeWord(cfg)]
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function addMissed(item: { word: string; meaning: string }): void {
    if (!item.word || missedSeen.has(item.word)) return
    missedSeen.add(item.word)
    missedWords.value.push({ word: item.word, meaning: item.meaning })
  }

  function start(level = 1) {
    base.hud.score = 0
    base.setCombo(0)
    base.beginLevel(level, fillQueue)
  }

  function completeWord(): void {
    const item = current.value
    if (mistakesInWord > 0) addMissed(item)
    recordReview(item.word, item.meaning, mistakesInWord === 0)
    base.addScore(computeWordPoints(item.word, mistakesInWord, base.hud.combo))
    base.hud.quotaDone++
    sfx.wordDone()
    wordDoneDelay = 0.35
    if (base.hud.quotaDone >= base.hud.quotaTotal) {
      wordDoneDelay = -1
      base.levelClearNow()
    }
  }

  function pickOption(i: number): void {
    const q = quiz.value
    if (
      !q ||
      q.picked !== -1 ||
      q.reviewPending ||
      wordDoneDelay >= 0 ||
      base.status.value !== 'playing'
    )
      return
    q.picked = i
    if (i === q.correct) {
      base.onCorrectKey()
      recordReview(current.value.word, current.value.meaning, true)
      base.addScore(computeWordPoints(current.value.word, 0, base.hud.combo))
      base.hud.quotaDone++
      sfx.wordDone()
      wordDoneDelay = 0.4
      if (base.hud.quotaDone >= base.hud.quotaTotal) {
        wordDoneDelay = -1
        base.levelClearNow()
      }
    } else {
      base.onWrongKey()
      errorFlash.value++
      addMissed(current.value)
      recordReview(current.value.word, current.value.meaning, false)
      if (pauseOnWrong) {
        // 停留在当前题并冻结读秒，等待用户看完例句后确认
        q.reviewPending = true
        wordDoneDelay = -1
      } else {
        wordDoneDelay = 0.6 // 短暂亮出正确答案后换题
      }
    }
  }

  function confirmReview(): void {
    const q = quiz.value
    if (!q?.reviewPending || base.status.value !== 'playing') return
    q.reviewPending = false
    wordDoneDelay = -1
    makeQuiz(base.levelConfig.value)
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
      } else if (quiz.value?.reviewPending) {
        confirmReview()
      }
      return
    }
    if (base.status.value !== 'playing' || wordDoneDelay >= 0) return

    if (style === 'quiz') {
      if (quiz.value?.reviewPending) return
      const idx = ['1', '2', '3', '4'].indexOf(e.key)
      if (idx >= 0) pickOption(idx)
      return
    }

    const key = e.key.toLowerCase()
    if (!/^[a-z]$/.test(key)) return

    const word = current.value.word
    const expected = word[typedLen.value]
    if (key === expected) {
      base.onCorrectKey()
      typedLen.value++
      if (typedLen.value >= word.length) completeWord()
    } else {
      base.onWrongKey()
      mistakesInWord++
      wrongKey.value = key
      errorFlash.value++
      // 默写：连错 2 次自动亮出下一个字母
      if (style === 'dictation' && mistakesInWord % 2 === 0 && reveal.value < word.length) {
        reveal.value++
      }
    }
  }

  function tick(dt: number) {
    // 英译中答错复盘：整局读秒（时限 / WPM 计时）暂停，确认后才恢复
    if (quiz.value?.reviewPending) return
    base.tickBase(dt, (dt2) => {
      if (wordDoneDelay >= 0) {
        wordDoneDelay -= dt2
        if (wordDoneDelay < 0) {
          wordDoneDelay = -1
          const cfg = base.levelConfig.value
          if (style === 'quiz') makeQuiz(cfg)
          else advanceWord(cfg)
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
    styleName: style,
    currentWord,
    currentMeaning,
    typedLen,
    reveal,
    errorFlash,
    wrongKey,
    preview,
    quiz,
    missedWords,
    countdownLeft: base.countdownLeft,
    lastClear: base.lastClear,
    pickOption,
    confirmReview,
  }
}
