<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { StudyStyle } from '../types'
import { useStudyFree } from '../composables/useStudyFree'
import { useGameLoop } from '../composables/useGameLoop'
import { wordSource } from '../composables/useWordSource'
import { isFavorite, toggleFavorite } from '../composables/useFavorites'
import { meaningOf } from '../data/words'
import WordSourcePicker from './WordSourcePicker.vue'
import WordbookPicker from './WordbookPicker.vue'
import StudyArena from './StudyArena.vue'
import QuizArena from './QuizArena.vue'
import VirtualKeyboard from './VirtualKeyboard.vue'

const props = defineProps<{ studyStyle: StudyStyle }>()
const emit = defineEmits<{ exit: [] }>()

const engine = useStudyFree(props.studyStyle, wordSource.value)

// 词卡 / 选择题自己管理例句与音标的展开状态，这里只拿一个调用句柄
type RevealHandle = { toggleReveal: () => void }
const studyArenaRef = ref<RevealHandle | null>(null)
const quizArenaRef = ref<RevealHandle | null>(null)

const activeFavorited = computed(() =>
  engine.currentWord.value ? isFavorite(engine.currentWord.value) : false,
)

function onToggleFavorite() {
  const word = engine.currentWord.value
  if (!word) return
  toggleFavorite(word, meaningOf(word))
}
const loop = useGameLoop((dt) => engine.tick(dt))

const STYLE_LABEL: Record<StudyStyle, string> = {
  dictation: '默写',
  copy: '抄写',
  quiz: '选择',
}

function onKeydown(e: KeyboardEvent) {
  if (e.repeat) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') {
    emit('exit')
    return
  }
  // 回车收藏 / 取消收藏，空格看例句（无例句时看音标）
  if (e.key === 'Enter') {
    e.preventDefault()
    onToggleFavorite()
    return
  }
  if (e.key === ' ' || e.code === 'Space') {
    e.preventDefault()
    studyArenaRef.value?.toggleReveal()
    quizArenaRef.value?.toggleReveal()
    return
  }
  engine.handleKey(e)
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  engine.start()
  loop.start()
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  loop.stop()
})

const isQuiz = computed(() => props.studyStyle === 'quiz')
</script>

<template>
  <div class="free-study" :class="{ 'is-quiz': isQuiz }">
    <header class="fs-top">
      <span class="fs-badge">背单词 · 自由练习 · {{ STYLE_LABEL[props.studyStyle] }}</span>
      <span class="fs-count">已完成 <b class="hud-num">{{ engine.done.value }}</b> 词 · 错词 <b class="hud-num">{{ engine.missedWords.value.length }}</b></span>
      <WordbookPicker compact />
      <WordSourcePicker compact />
      <button class="fs-exit" title="退出 (ESC)" @click="emit('exit')">✕ 退出</button>
    </header>

    <div class="fs-stage">
      <StudyArena
        ref="studyArenaRef"
        v-if="!isQuiz"
        :study-style="props.studyStyle as 'dictation' | 'copy'"
        :word="engine.currentWord.value"
        :meaning="engine.currentMeaning.value"
        :typed-len="engine.typedLen.value"
        :reveal="engine.reveal.value"
        :error-flash="engine.errorFlash.value"
        :favorited="activeFavorited"
        @toggle-favorite="onToggleFavorite"
      />
      <QuizArena
        ref="quizArenaRef"
        v-else
        :word="engine.currentWord.value"
        :options="engine.quiz.value?.options ?? []"
        :correct="engine.quiz.value?.correct ?? 0"
        :picked="engine.quiz.value?.picked ?? -1"
        :error-flash="engine.errorFlash.value"
        :favorited="activeFavorited"
        @pick="engine.pickOption"
        @toggle-favorite="onToggleFavorite"
      />
    </div>

    <div v-if="!isQuiz" class="vkb-slot">
      <VirtualKeyboard
        :next-key="engine.nextKey.value"
        :error-flash="engine.errorFlash.value"
        :wrong-key="engine.wrongKey.value"
      />
    </div>
    <div v-else class="fs-quiz-pad"></div>

    <div class="fs-foot">
      <span class="foot-key">ESC</span> 退出练习 · 答错的词会记入错词
    </div>
  </div>
</template>

<style scoped>
.free-study {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 14px 18px 8px;
  gap: 10px;
}

.fs-top {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: center;
}
.fs-badge {
  font-size: 12px;
  letter-spacing: 0.25em;
  color: var(--amber);
  border: 1px solid rgba(255, 184, 0, 0.4);
  border-radius: 6px;
  padding: 5px 12px;
}
.fs-count {
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.1em;
}
.fs-count b {
  color: var(--text);
  font-weight: 400;
}
.fs-exit {
  margin-left: auto;
  background: rgba(10, 20, 40, 0.6);
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  padding: 5px 12px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.fs-exit:hover {
  color: var(--err);
  border-color: rgba(255, 56, 96, 0.5);
}

.fs-stage {
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(4, 8, 18, 0.5);
  overflow: hidden;
}

.fs-quiz-pad {
  height: 64px;
}

.vkb-slot {
  flex: none;
  width: 100%;
  min-width: 0;
}

.fs-foot {
  text-align: center;
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.2em;
  padding-bottom: 6px;
}
.foot-key {
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1px 7px;
  color: var(--amber);
}

@media (max-width: 600px) {
  .free-study {
    padding: max(8px, env(safe-area-inset-top, 0px)) max(8px, env(safe-area-inset-right, 0px))
      max(6px, env(safe-area-inset-bottom, 0px)) max(8px, env(safe-area-inset-left, 0px));
    gap: 8px;
  }
  .fs-top {
    flex-wrap: wrap;
    gap: 8px;
  }
  .fs-badge {
    font-size: 10px;
    letter-spacing: 0.12em;
    padding: 4px 8px;
  }
  .fs-count {
    font-size: 11px;
  }
  .fs-exit {
    min-height: 44px;
    padding: 4px 10px;
    font-size: 11px;
  }
  .fs-stage {
    border-radius: 8px;
  }
  .fs-foot {
    font-size: 10px;
    letter-spacing: 0.1em;
  }
}

/* 触屏没有 ESC，去掉按键提示 */
@media (pointer: coarse) {
  .fs-foot {
    display: none;
  }
}

/* 横屏矮屏：压缩顶栏与占位，舞台优先 */
@media (max-height: 560px) {
  .free-study {
    gap: 6px;
    padding: max(6px, env(safe-area-inset-top)) calc(6px + env(safe-area-inset-right))
      max(6px, env(safe-area-inset-bottom)) calc(6px + env(safe-area-inset-left));
  }
  .fs-badge,
  .fs-count,
  .fs-foot {
    display: none;
  }
  .fs-top {
    gap: 6px;
  }
  .fs-quiz-pad {
    height: 20px;
  }
}

/* 横屏矮屏：舞台与虚拟键盘左右分栏，避免竖排键盘把舞台压扁 */
@media (orientation: landscape) and (max-height: 560px) {
  .free-study {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    grid-template-rows: auto minmax(0, 1fr);
  }
  .free-study.is-quiz {
    grid-template-columns: minmax(0, 1fr);
  }
  .fs-top {
    grid-column: 1 / -1;
  }
  .fs-stage {
    grid-column: 1;
    grid-row: 2;
    min-height: 0;
  }
  .free-study.is-quiz .fs-stage {
    grid-column: 1 / -1;
  }
  .vkb-slot {
    grid-column: 2;
    grid-row: 2;
    width: auto;
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: center;
    overflow: hidden;
  }
  .fs-quiz-pad {
    display: none;
  }
}
</style>
