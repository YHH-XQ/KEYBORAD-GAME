<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import type { StudyStyle } from '../types'
import { useStudyFree } from '../composables/useStudyFree'
import { useGameLoop } from '../composables/useGameLoop'
import StudyArena from './StudyArena.vue'
import QuizArena from './QuizArena.vue'
import VirtualKeyboard from './VirtualKeyboard.vue'

const props = defineProps<{ studyStyle: StudyStyle }>()
const emit = defineEmits<{ exit: [] }>()

const engine = useStudyFree(props.studyStyle)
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
  <div class="free-study">
    <header class="fs-top">
      <span class="fs-badge">背单词 · 自由练习 · {{ STYLE_LABEL[props.studyStyle] }}</span>
      <span class="fs-count">已完成 <b class="hud-num">{{ engine.done.value }}</b> 词 · 错词 <b class="hud-num">{{ engine.missedWords.value.length }}</b></span>
      <button class="fs-exit" title="退出 (ESC)" @click="emit('exit')">✕ 退出</button>
    </header>

    <div class="fs-stage">
      <StudyArena
        v-if="!isQuiz"
        :study-style="props.studyStyle as 'dictation' | 'copy'"
        :word="engine.currentWord.value"
        :meaning="engine.currentMeaning.value"
        :typed-len="engine.typedLen.value"
        :reveal="engine.reveal.value"
        :preview="engine.preview.value"
        :error-flash="engine.errorFlash.value"
      />
      <QuizArena
        v-else
        :word="engine.currentWord.value"
        :options="engine.quiz.value?.options ?? []"
        :correct="engine.quiz.value?.correct ?? 0"
        :picked="engine.quiz.value?.picked ?? -1"
        :error-flash="engine.errorFlash.value"
        @pick="engine.pickOption"
      />
    </div>

    <VirtualKeyboard
      v-if="!isQuiz"
      :next-key="engine.nextKey.value"
      :error-flash="engine.errorFlash.value"
      :wrong-key="engine.wrongKey.value"
    />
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
</style>
