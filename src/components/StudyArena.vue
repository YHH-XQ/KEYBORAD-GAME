<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import TypedWord from './TypedWord.vue'
import { ensurePhrases, phrasesOf } from '../services/phrases'
import { phoneticOf } from '../data/words'

const props = defineProps<{
  /** dictation = 默写（字母槽），copy = 抄写（整词可见） */
  studyStyle: 'dictation' | 'copy'
  word: string
  meaning: string
  typedLen: number
  /** 默写模式可见的提示字母数 */
  reveal?: number
  errorFlash?: number
  /** 当前单词是否已收藏 */
  favorited?: boolean
}>()

const emit = defineEmits<{ toggleFavorite: [] }>()

// 错误时整体抖动
const shakeClass = ref(0)
watch(
  () => props.errorFlash,
  () => shakeClass.value++,
)

// 短语例句（当前词库短语数据按需加载；在 computed 中调用 phrasesOf 以跟踪加载完成）
onMounted(() => void ensurePhrases())
const phrases = computed(() => phrasesOf(props.word).slice(0, 2))

// ECDICT 音标；有例句时随例句展开显示，无例句时由按钮单独揭示
const phonetic = computed(() => phoneticOf(props.word))

/** 例句 / 音标默认收起（默写模式直接显示会泄露答案），切词自动收起 */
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

/** 供屏幕快捷键调用：优先展开例句，无例句时展开音标 */
function toggleReveal() {
  if (phrases.value.length) togglePhrases()
  else if (phonetic.value) togglePhonetic()
}
defineExpose({ toggleReveal })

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
      <div class="word-holder" :style="'--len:' + slots.length">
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

      <button
        class="fav-btn"
        :class="{ on: favorited }"
        type="button"
        :title="favorited ? '取消收藏' : '收藏这个单词，可用于收藏词源'"
        @mousedown.prevent
        @click="emit('toggleFavorite')"
      >
        {{ favorited ? '★ 已收藏' : '☆ 收藏' }}
      </button>

      <!-- 有例句：展开例句时一并显示音标；无例句：单独按钮揭示音标 -->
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
  max-width: 900px;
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

/* 音标（随例句展开或按钮揭示） */
.phrase-phonetic {
  font-family: "Times New Roman", "Noto Sans IPA", "Segoe UI", serif;
  font-size: clamp(16px, 2vw, 22px);
  letter-spacing: 0.04em;
  color: var(--cyan);
  opacity: 0.9;
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.3);
  text-align: center;
}

/* 收藏按钮 */
.fav-btn {
  background: none;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  padding: 3px 12px;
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
  flex-wrap: wrap;
  gap: 6px 16px;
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

@media (max-width: 600px) {
  .arena {
    padding: 10px;
  }
  .arena-grid {
    gap: 14px;
    padding: 6px 0;
  }
  .word-holder {
    gap: clamp(2px, 1.5vw, 6px);
    max-width: 100%;
  }
  /* 字母槽按词长缩放：18 字母的长词也能排在一行 */
  .slot {
    width: clamp(14px, calc(82vw / (var(--len) + 1.6)), 34px);
    height: clamp(30px, 11vw, 46px);
    font-size: clamp(11px, calc(82vw / (var(--len) + 1.6) * 0.7), 26px);
  }
  .meaning-text {
    font-size: clamp(17px, 5vw, 30px);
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
}

@media (pointer: coarse) {
  .fav-btn,
  .phrase-toggle {
    min-height: 40px;
    padding: 8px 16px;
  }
}

@media (max-height: 560px) {
  .arena {
    padding: 6px 10px;
  }
  .arena-grid {
    gap: 8px;
    padding: 4px 0;
  }
  .meaning-tag {
    margin-bottom: 4px;
  }
  .meaning-text {
    font-size: clamp(15px, 4vw, 26px);
    line-height: 1.25;
  }
  .fav-btn,
  .phrase-toggle {
    min-height: 32px;
    padding: 2px 10px;
  }
}
</style>
