<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { ensurePhrases, phrasesOf } from '../services/phrases'
import { phoneticOf } from '../data/words'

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
  /** 当前单词是否已收藏 */
  favorited?: boolean
  /** 英译中答错后停留在当前题，等待用户看完例句并确认 */
  reviewPending?: boolean
  /** 答错时是否要求先看例句并确认（仅英译中；用于操作提示文案） */
  requireConfirm?: boolean
}>()

const emit = defineEmits<{ pick: [i: number]; toggleFavorite: []; confirm: [] }>()

// 答错时题目抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)

// 短语例句（辅助记忆）
const phrasesLoading = ref(false)
onMounted(() => {
  phrasesLoading.value = true
  void ensurePhrases().finally(() => {
    phrasesLoading.value = false
  })
})
const phrases = computed(() => phrasesOf(props.word).slice(0, 2))

// ECDICT 音标；有例句时随例句展开显示，无例句时由按钮单独揭示
const phonetic = computed(() => phoneticOf(props.word))

/** 例句 / 音标默认收起，切题自动收起 */
const showPhrases = ref(false)
const showPhonetic = ref(false)
watch(
  () => props.word,
  () => {
    showPhrases.value = false
    showPhonetic.value = false
  },
)
const togglePhrases = () => (showPhrases.value = !showPhrases.value)
const togglePhonetic = () => (showPhonetic.value = !showPhonetic.value)

// 答错进入复盘时自动展开例句（含音标），确认换题后由切题逻辑收起
watch(
  () => props.reviewPending,
  (pending) => {
    if (pending) {
      showPhrases.value = true
      showPhonetic.value = false
    }
  },
  { immediate: true },
)

/** 供屏幕快捷键调用：优先展开例句，无例句时展开音标；复盘期间保持展开 */
function toggleReveal() {
  if (props.reviewPending) return
  if (phrases.value.length) togglePhrases()
  else if (phonetic.value) togglePhonetic()
}
defineExpose({ toggleReveal })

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
        <div class="prompt-row">
          <div class="prompt-word" :style="'--len:' + word.length">{{ word }}</div>
          <button
            class="fav-btn"
            :class="{ on: favorited }"
            type="button"
            :title="favorited ? '取消收藏' : '收藏这个单词，可用于收藏词源'"
            @mousedown.prevent
            @click="emit('toggleFavorite')"
          >
            {{ favorited ? '★' : '☆' }}
          </button>
        </div>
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

      <!-- 普通状态：有例句时展开例句并一并显示音标；无例句时单独揭示音标 -->
      <template v-if="!reviewPending">
        <button v-if="phrases.length" class="phrase-toggle" type="button" @click="togglePhrases">
          {{ showPhrases ? '收起例句 ▴' : '看例句 ▾' }}
        </button>
        <button
          v-else-if="phonetic"
          class="phrase-toggle"
          type="button"
          @click="togglePhonetic"
        >
          {{ showPhonetic ? '收起音标 ▴' : '看音标 ▾' }}
        </button>
        <div v-if="showPhrases && phrases.length" class="phrases">
          <div v-if="phonetic" class="phrase-phonetic">{{ phonetic }}</div>
          <div v-for="p in phrases" :key="p.phrase" class="phrase-row">
            <span class="phrase-en">{{ p.phrase }}</span>
            <span class="phrase-cn">{{ p.translation }}</span>
          </div>
        </div>
        <div v-else-if="showPhonetic && phonetic" class="phrase-phonetic standalone">
          {{ phonetic }}
        </div>
      </template>

      <!-- 英译中答错复盘：固定展开例句，读秒冻结，确认后才进入下一题 -->
      <div v-else class="review-panel" role="region" aria-label="答错复盘">
        <div class="review-head">
          <span class="review-title">答错了 · 看例句记单词</span>
          <span class="review-paused">⏸ 已暂停读秒</span>
        </div>
        <div v-if="phonetic" class="phrase-phonetic">{{ phonetic }}</div>
        <div v-if="phrases.length" class="phrases review-phrases">
          <div v-for="p in phrases" :key="p.phrase" class="phrase-row">
            <span class="phrase-en">{{ p.phrase }}</span>
            <span class="phrase-cn">{{ p.translation }}</span>
          </div>
        </div>
        <div v-else-if="phrasesLoading" class="review-empty">例句加载中…</div>
        <div v-else class="review-empty">该词暂无例句，请记住正确释义后继续</div>
        <div class="review-answer">
          正确释义<span>{{ options[correct] }}</span>
        </div>
        <button class="review-confirm" type="button" @click="emit('confirm')">
          我已看完，进入下一题
          <span class="review-key">Enter</span>
        </button>
      </div>

      <div class="quiz-hint">
        <template v-if="reviewPending">
          <span class="hint-touch">看完例句后点击「我已看完」继续</span>
          <span class="hint-kb"
            >看完例句后按 <span class="foot-key">Enter</span> 或点击按钮进入下一题</span
          >
        </template>
        <template v-else-if="requireConfirm">
          <span class="hint-touch">点击选项作答 · 答错看例句后继续</span>
          <span class="hint-kb"
            >按 <span class="foot-key">1-4</span> 或点击选择 · 答错看例句后继续</span
          >
        </template>
        <template v-else>
          <span class="hint-touch">点击选项作答 · 答错将换题</span>
          <span class="hint-kb"
            >按 <span class="foot-key">1-4</span> 或点击选择 · 答错将换题</span
          >
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.arena {
  flex: 1;
  display: flex;
  align-items: center;
  align-items: safe center;
  justify-content: center;
  padding: 20px;
  min-height: 0;
  overflow-y: auto;
}

.arena-grid {
  position: relative;
  width: 100%;
  max-width: 760px;
  height: auto;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  padding: 12px 0;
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
.prompt-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}
.prompt-word {
  font-family: var(--font-mono);
  font-size: clamp(30px, 5vw, 48px);
  color: var(--cyan);
  text-shadow: 0 0 18px rgba(0, 240, 255, 0.5);
  letter-spacing: 0.1em;
}
.fav-btn {
  flex: none;
  width: 32px;
  height: 32px;
  background: none;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--dim);
  font-size: 17px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.fav-btn:hover {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.5);
}
.fav-btn.on {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 14px rgba(255, 184, 0, 0.18);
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

/* 音标（随例句展开或按钮揭示） */
.phrase-phonetic {
  font-family: "Times New Roman", "Noto Sans IPA", "Segoe UI", serif;
  font-size: 18px;
  letter-spacing: 0.05em;
  color: var(--cyan);
  opacity: 0.9;
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.25);
  text-align: center;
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

/* 答错复盘：例句面板 + 确认按钮 */
.review-panel {
  width: 100%;
  max-width: 680px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  padding: 14px 18px 16px;
  border: 1px solid rgba(255, 56, 96, 0.42);
  border-radius: 10px;
  background: rgba(16, 10, 24, 0.78);
  box-shadow: 0 0 26px rgba(255, 56, 96, 0.12);
  animation: review-in 0.25s ease;
}
@keyframes review-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.review-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.review-title {
  font-size: 12px;
  letter-spacing: 0.18em;
  color: var(--err);
}
.review-paused {
  font-size: 11px;
  letter-spacing: 0.12em;
  color: var(--amber);
  border: 1px solid rgba(255, 184, 0, 0.4);
  border-radius: 4px;
  padding: 2px 8px;
  white-space: nowrap;
}
.review-phrases {
  align-self: center;
  gap: 10px;
  max-width: 100%;
}
.review-phrases .phrase-row {
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}
.review-phrases .phrase-en {
  font-size: 17px;
  line-height: 1.45;
}
.review-phrases .phrase-cn {
  font-size: 14px;
  line-height: 1.45;
}
.review-empty {
  text-align: center;
  font-size: 13px;
  color: var(--dim);
  padding: 4px 0;
}
.review-answer {
  text-align: center;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--dim);
}
.review-answer span {
  margin-left: 8px;
  font-size: 15px;
  letter-spacing: 0.02em;
  color: var(--ok);
}
.review-confirm {
  align-self: center;
  margin-top: 2px;
  min-height: 44px;
  padding: 10px 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.1em;
  color: var(--bg-0);
  background: var(--cyan);
  border: 1px solid var(--cyan);
  border-radius: 8px;
  cursor: pointer;
  box-shadow: 0 0 18px rgba(0, 240, 255, 0.35);
  transition: background 0.15s, box-shadow 0.15s, transform 0.15s;
}
.review-confirm:hover,
.review-confirm:focus-visible {
  background: #63f7ff;
  box-shadow: 0 0 26px rgba(0, 240, 255, 0.6);
  transform: translateY(-1px);
  outline: none;
}
.review-confirm:active {
  transform: translateY(0);
}
.review-key {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: 11px;
  letter-spacing: 0.06em;
  border: 1px solid rgba(4, 6, 13, 0.45);
  border-radius: 4px;
  padding: 1px 6px;
}

.quiz-hint {
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.2em;
  opacity: 0.8;
}
.hint-touch {
  display: none;
}
/* 触屏没有 1-4 物理键，提示改为点击 */
@media (hover: none) {
  .hint-kb {
    display: none;
  }
  .hint-touch {
    display: inline;
  }
}
.foot-key {
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1px 6px;
  color: var(--amber);
}

@media (max-width: 600px) {
  .arena {
    padding: 10px;
  }
  .arena-grid {
    gap: 14px;
    padding: 6px 0;
  }
  /* 题面按词长缩放，长词不撑破屏宽 */
  .prompt-word {
    font-size: clamp(18px, calc(78vw / (var(--len) * 0.7)), 40px);
  }
  .options {
    gap: 8px;
  }
  .option {
    padding: 10px 12px;
    font-size: 13px;
  }
  .phrase-row {
    font-size: 12px;
    gap: 4px 8px;
  }
  .phrase-en {
    font-size: 13px;
  }
  .phrase-cn {
    font-size: 12px;
  }
  .review-panel {
    padding: 10px 12px 12px;
    gap: 8px;
  }
  .review-title {
    letter-spacing: 0.1em;
  }
  .review-phrases .phrase-en {
    font-size: 14px;
  }
  .review-phrases .phrase-cn {
    font-size: 12px;
  }
  .review-confirm {
    width: 100%;
    min-height: 44px;
    padding: 10px 14px;
    font-size: 12px;
  }
  .quiz-hint {
    letter-spacing: 0.08em;
    text-align: center;
  }
  /* 窄屏/手机同样不显示 1-4 物理键提示 */
  .hint-kb {
    display: none;
  }
  .hint-touch {
    display: inline;
  }
}

@media (max-width: 400px) {
  .options {
    grid-template-columns: 1fr;
  }
}

@media (pointer: coarse) {
  .fav-btn {
    width: 40px;
    height: 40px;
    font-size: 18px;
  }
  .phrase-toggle {
    min-height: 40px;
    padding: 8px 14px;
  }
  .review-key {
    display: none;
  }
}

@media (max-height: 560px) {
  .arena {
    padding: 6px 10px;
  }
  .arena-grid {
    gap: 6px;
    padding: 4px 0;
  }
  .prompt-tag {
    margin-bottom: 4px;
  }
  .prompt-word {
    font-size: clamp(16px, 4vw, 30px);
  }
  .option {
    padding: 7px 10px;
  }
  .fav-btn {
    width: 34px;
    height: 34px;
    font-size: 15px;
  }
  .phrase-toggle {
    min-height: 30px;
    padding: 2px 10px;
  }
  .review-panel {
    padding: 7px 12px 8px;
    gap: 5px;
  }
  .review-confirm {
    min-height: 34px;
    padding: 5px 18px;
  }
  .quiz-hint {
    display: none;
  }
}
</style>
