import { computed, ref, type ComputedRef } from 'vue'
import type { StudyMissed, StudyStyle } from '../types'
import { pickWord, meaningOf } from '../data/words'
import { VOCAB } from '../data/cet6-words'
import { sfx } from './useAudio'

/**
 * 背单词自由练习引擎：无时限、无计分、无纪录，循环出词。
 * 玩法规则与 useStudyMode 一致（默写连错提示 / 抄写 / 四选一），
 * 只记完成数与错词本；由 FreeStudyScreen 驱动。
 */

export function useStudyFree(style: StudyStyle) {
  const current = ref({ word: '', meaning: '' })
  const typedLen = ref(0)
  const reveal = ref(1)
  const errorFlash = ref(0)
  const wrongKey = ref('')
  const quiz = ref<{ options: string[]; correct: number; picked: number } | null>(null)
  const missedWords = ref<StudyMissed[]>([])
  const missedSeen = new Set<string>()
  const recent = new Set<string>()
  /** 已完成词数 */
  const done = ref(0)
  const queue = ref<{ word: string; meaning: string }[]>([])

  let mistakesInWord = 0
  let wordDoneDelay = -1

  const currentWord: ComputedRef<string> = computed(() => current.value.word)
  const currentMeaning: ComputedRef<string> = computed(() => current.value.meaning)
  const preview: ComputedRef<string[]> = computed(() =>
    queue.value.map((q) => (style === 'dictation' ? q.meaning : q.word)),
  )
  const nextKey: ComputedRef<string> = computed(() => {
    if (style === 'quiz' || wordDoneDelay >= 0) return ''
    return style === 'copy' ? current.value.word[typedLen.value] ?? '' : ''
  })

  function takeWord(): { word: string; meaning: string } {
    // 自由练习统一出 3~8 字母词，难度适中
    const w = pickWord(3, 8, recent)
    return { word: w, meaning: meaningOf(w) }
  }

  function makeQuiz(): void {
    const item = takeWord()
    const options = [item.meaning]
    for (let guard = 0; options.length < 4 && guard < 200; guard++) {
      const m = meaningOf(VOCAB[Math.floor(Math.random() * VOCAB.length)].word)
      if (m && !options.includes(m)) options.push(m)
    }
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[options[i], options[j]] = [options[j], options[i]]
    }
    quiz.value = { options, correct: options.indexOf(item.meaning), picked: -1 }
    current.value = item
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function advanceWord(): void {
    current.value = queue.value.shift() ?? takeWord()
    queue.value.push(takeWord())
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function addMissed(item: { word: string; meaning: string }): void {
    if (!item.word || missedSeen.has(item.word)) return
    missedSeen.add(item.word)
    missedWords.value.push({ word: item.word, meaning: item.meaning })
  }

  function start(): void {
    missedSeen.clear()
    missedWords.value = []
    done.value = 0
    if (style === 'quiz') {
      makeQuiz()
      return
    }
    current.value = takeWord()
    queue.value = [takeWord(), takeWord(), takeWord()]
    typedLen.value = 0
    reveal.value = 1
    mistakesInWord = 0
  }

  function completeWord(): void {
    if (mistakesInWord > 0) addMissed(current.value)
    done.value++
    sfx.wordDone()
    wordDoneDelay = 0.3
  }

  function pickOption(i: number): void {
    const q = quiz.value
    if (!q || q.picked !== -1 || wordDoneDelay >= 0) return
    q.picked = i
    if (i === q.correct) {
      done.value++
      sfx.wordDone()
      wordDoneDelay = 0.4
    } else {
      errorFlash.value++
      addMissed(current.value)
      wordDoneDelay = 0.6
    }
  }

  function handleKey(e: KeyboardEvent) {
    if (wordDoneDelay >= 0) return
    if (style === 'quiz') {
      const idx = ['1', '2', '3', '4'].indexOf(e.key)
      if (idx >= 0) pickOption(idx)
      return
    }
    const key = e.key.toLowerCase()
    if (!/^[a-z]$/.test(key)) return
    const word = current.value.word
    if (key === word[typedLen.value]) {
      sfx.correct(done.value)
      typedLen.value++
      if (typedLen.value >= word.length) completeWord()
    } else {
      sfx.wrong()
      mistakesInWord++
      wrongKey.value = key
      errorFlash.value++
      if (style === 'dictation' && mistakesInWord % 2 === 0 && reveal.value < word.length) {
        reveal.value++
      }
    }
  }

  function tick(dt: number) {
    if (wordDoneDelay >= 0) {
      wordDoneDelay -= dt
      if (wordDoneDelay < 0) {
        wordDoneDelay = -1
        if (style === 'quiz') makeQuiz()
        else advanceWord()
      }
    }
  }

  return {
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
    done,
    nextKey,
    start,
    handleKey,
    pickOption,
    tick,
  }
}

export type StudyFreeEngine = ReturnType<typeof useStudyFree>
