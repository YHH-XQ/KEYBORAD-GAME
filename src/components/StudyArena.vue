<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import TypedWord from './TypedWord.vue'
import { ensurePhrases, phrasesOf } from '../services/phrases'

const props = defineProps<{
  /** dictation = 默写（字母槽），copy = 抄写（整词可见） */
  studyStyle: 'dictation' | 'copy'
  word: string
  meaning: string
  typedLen: number
  /** 默写模式可见的提示字母数 */
  reveal?: number
  preview: string[]
  errorFlash?: number
}>()

// 错误时整体抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)

// 短语例句（原始 CET6 数据按需加载；在 computed 中调用 phrasesOf 以跟踪加载完成）
onMounted(() => void ensurePhrases())
const phrases = computed(() => phrasesOf(props.word).slice(0, 2))

/** 例句默认收起（直接显示会泄露默写答案），点击揭示，切词自动收起 */
const showPhrases = ref(false)
watch(
  () => props.word,
  () => (showPhrases.value = false),
)
const togglePhrases = () => (showPhrases.value = !showPhrases.value)

const slots = computed(() => {
  const revealAt = props.reveal ?? props.word.length
  return props.word.split('').map((ch, i) => ({
    ch,
    state: i < props.typedLen ? 'done' : i < revealAt ? 'hint' : 'hidden',
  }))
})
</script>

<template>
  <div class="arena" :key="shakeClass">
    <div class="arena-grid">
      <span class="corner c-tl"></span><span class="corner c-tr"></span>
      <span class="corner c-bl"></span><span class="corner c-br"></span>

      <!-- 中文释义主提示 -->
      <div class="meaning-holder">
        <span class="meaning-tag">中文释义</span>
        <div class="meaning-text">{{ meaning || '…' }}</div>
      </div>

      <!-- 默写字母槽 / 抄写整词 -->
      <div class="word-holder">
        <template v-if="studyStyle === 'dictation'">
          <span
            v-for="(s, i) in slots"
            :key="i"
            class="slot"
            :class="s.state"
          >{{ s.state === 'hidden' ? '·' : s.ch }}</span>
        </template>
        <TypedWord v-else :word="word" :typed="typedLen" size="lg" />
      </div>

      <!-- 短语例句：默认收起，点击揭示，切词自动收起 -->
      <button v-if="phrases.length" class="phrase-toggle" type="button" @click="togglePhrases">
        {{ showPhrases ? '收起例句 ▴' : '看例句 ▾' }}
      </button>
      <div v-if="showPhrases && phrases.length" class="phrases">
        <div v-for="p in phrases" :key="p.phrase" class="phrase-row">
          <span class="phrase-en">{{ p.phrase }}</span>
          <span class="phrase-cn">{{ p.translation }}</span>
        </div>
      </div>

      <!-- NEXT 预览 -->
      <div class="preview">
        <span class="preview-label">NEXT</span>
        <span
          v-for="(w, i) in preview"
          :key="i"
          class="preview-item"
          :style="{ opacity: 1 - i * 0.25 }"
        >{{ w }}</span>
      </div>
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
  max-width: 900px;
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

/* 释义 */
.meaning-holder {
  text-align: center;
}
.meaning-tag {
  display: inline-block;
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 10px 2px 14px;
  margin-bottom: 12px;
}
.meaning-text {
  font-size: clamp(22px, 3.4vw, 34px);
  color: var(--amber);
  text-shadow: 0 0 18px rgba(255, 184, 0, 0.35);
  letter-spacing: 0.12em;
  line-height: 1.5;
  max-width: 720px;
}

/* 字母槽（默写） */
.word-holder {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: center;
}
.slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 46px;
  font-size: 26px;
  border-bottom: 2px solid var(--line-strong);
}
.slot.done {
  color: var(--ok);
  text-shadow: 0 0 12px rgba(61, 255, 139, 0.7);
  border-bottom-color: rgba(61, 255, 139, 0.6);
}
.slot.hint {
  color: rgba(255, 184, 0, 0.85);
  text-shadow: 0 0 10px rgba(255, 184, 0, 0.4);
}
.slot.hidden {
  color: transparent;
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

/* NEXT */
.preview {
  display: flex;
  align-items: center;
  gap: 18px;
  font-size: 14px;
  min-height: 20px;
}
.preview-label {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 8px 2px 12px;
}
.preview-item {
  color: var(--dim);
  letter-spacing: 0.08em;
}
</style>
