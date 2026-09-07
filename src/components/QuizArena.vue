<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { ensurePhrases, phrasesOf } from '../services/phrases'

const props = defineProps<{
  /** 题目单词 */
  word: string
  /** 4 个中文释义选项 */
  options: string[]
  /** 正确项下标 */
  correct: number
  /** 已选项下标（-1 = 未作答） */
  picked: number
  errorFlash?: number
}>()

const emit = defineEmits<{ pick: [i: number] }>()

// 答错时题目抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)

// 短语例句（辅助记忆）
onMounted(() => void ensurePhrases())
const phrases = computed(() => phrasesOf(props.word).slice(0, 2))

/** 例句默认收起，点击揭示，切题自动收起 */
const showPhrases = ref(false)
watch(
  () => props.word,
  () => (showPhrases.value = false),
)
const togglePhrases = () => (showPhrases.value = !showPhrases.value)

function optionClass(i: number): string {
  if (props.picked === -1) return ''
  if (i === props.correct) return 'right'
  if (i === props.picked) return 'wrong'
  return 'faded'
}
</script>

<template>
  <div class="arena" :key="shakeClass">
    <div class="arena-grid">
      <span class="corner c-tl"></span><span class="corner c-tr"></span>
      <span class="corner c-bl"></span><span class="corner c-br"></span>

      <div class="prompt-holder">
        <span class="prompt-tag">选出正确释义</span>
        <div class="prompt-word">{{ word }}</div>
      </div>

      <div class="options">
        <button
          v-for="(opt, i) in options"
          :key="i"
          class="option"
          :class="optionClass(i)"
          :disabled="picked !== -1"
          @click="emit('pick', i)"
        >
          <span class="opt-key">{{ i + 1 }}</span>
          <span class="opt-text">{{ opt }}</span>
        </button>
      </div>

      <!-- 短语例句：默认收起，点击揭示，切题自动收起 -->
      <button v-if="phrases.length" class="phrase-toggle" type="button" @click="togglePhrases">
        {{ showPhrases ? '收起例句 ▴' : '看例句 ▾' }}
      </button>
      <div v-if="showPhrases && phrases.length" class="phrases">
        <div v-for="p in phrases" :key="p.phrase" class="phrase-row">
          <span class="phrase-en">{{ p.phrase }}</span>
          <span class="phrase-cn">{{ p.translation }}</span>
        </div>
      </div>

      <div class="quiz-hint">按 <span class="foot-key">1-4</span> 或点击选择 · 答错将换题</div>
    </div>
  </div>
</template>

<style scoped>
.arena {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  min-height: 0;
}

.arena-grid {
  position: relative;
  width: 100%;
  max-width: 760px;
  height: 100%;
  min-height: 260px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  animation: shake 0.25s ease;
}

.corner {
  position: absolute;
  width: 22px;
  height: 22px;
  border: 2px solid var(--line-strong);
  opacity: 0.6;
}
.c-tl { top: 0; left: 0; border-right: none; border-bottom: none; }
.c-tr { top: 0; right: 0; border-left: none; border-bottom: none; }
.c-bl { bottom: 0; left: 0; border-right: none; border-top: none; }
.c-br { bottom: 0; right: 0; border-left: none; border-top: none; }

.prompt-holder {
  text-align: center;
}
.prompt-tag {
  display: inline-block;
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 10px 2px 14px;
  margin-bottom: 12px;
}
.prompt-word {
  font-family: var(--font-mono);
  font-size: clamp(30px, 5vw, 48px);
  color: var(--cyan);
  text-shadow: 0 0 18px rgba(0, 240, 255, 0.5);
  letter-spacing: 0.1em;
}

.options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  width: 100%;
  max-width: 680px;
}

.option {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  padding: 13px 16px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 15px;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: border-color 0.15s, box-shadow 0.15s, opacity 0.15s, transform 0.15s;
}
.option:hover:not(:disabled) {
  border-color: rgba(255, 184, 0, 0.5);
  box-shadow: 0 0 18px rgba(255, 184, 0, 0.15);
  transform: translateY(-2px);
}
.option:disabled {
  cursor: default;
}
.opt-key {
  flex: none;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--amber);
  border: 1px solid rgba(255, 184, 0, 0.45);
  border-radius: 5px;
}
.opt-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.4;
}

.option.right {
  border-color: var(--ok);
  box-shadow: 0 0 20px rgba(61, 255, 139, 0.3);
  color: var(--ok);
}
.option.right .opt-key {
  color: var(--ok);
  border-color: var(--ok);
}
.option.wrong {
  border-color: var(--err);
  box-shadow: 0 0 20px rgba(255, 56, 96, 0.3);
  color: var(--err);
}
.option.wrong .opt-key {
  color: var(--err);
  border-color: var(--err);
}
.option.faded {
  opacity: 0.35;
}

/* 例句揭示按钮 */
.phrase-toggle {
  background: none;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.15em;
  padding: 4px 14px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.phrase-toggle:hover {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.45);
}

/* 短语例句 */
.phrases {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 640px;
}
.phrase-row {
  font-size: 15px;
  display: flex;
  gap: 16px;
  justify-content: center;
  align-items: baseline;
}
.phrase-en {
  font-size: 17px;
  color: var(--cyan);
  opacity: 0.9;
}
.phrase-cn {
  font-size: 15px;
  color: var(--dim);
}

.quiz-hint {
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.2em;
  opacity: 0.8;
}
.foot-key {
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1px 6px;
  color: var(--amber);
}
</style>
