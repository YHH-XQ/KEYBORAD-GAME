<script setup lang="ts">
import { computed, watch } from 'vue'
import type { WordSource } from '../types'
import { SOURCE_OPTIONS, setWordSource, wordSource, wordsForSource } from '../composables/useWordSource'

defineProps<{ compact?: boolean }>()

// 数量按当前词库统计；切换词库后重新计算，词源清空时自动回退全库
const counts = computed<Record<WordSource, number>>(() => ({
  all: 0,
  favorites: wordsForSource('favorites').length,
  review: wordsForSource('review').length,
}))

function isDisabled(id: WordSource): boolean {
  return id !== 'all' && counts.value[id] === 0
}

// 收藏 / 待复习被清空时，把失效的词源自动切回全库
watch(
  counts,
  (c) => {
    if (wordSource.value !== 'all' && c[wordSource.value] === 0) setWordSource('all')
  },
  { immediate: true },
)
</script>

<template>
  <div class="wsp" :class="{ compact }">
    <span class="wsp-label">词源</span>
    <button
      v-for="opt in SOURCE_OPTIONS"
      :key="opt.id"
      type="button"
      class="wsp-btn"
      :class="{ on: wordSource === opt.id, empty: isDisabled(opt.id) }"
      :disabled="isDisabled(opt.id)"
      :title="opt.hint + (isDisabled(opt.id) ? '（暂无，去游戏中点 ☆ 收藏）' : '')"
      @click="setWordSource(opt.id)"
    >
      <span class="wsp-name">{{ opt.label }}</span>
      <span v-if="opt.id !== 'all'" class="wsp-count">{{ counts[opt.id] }}</span>
    </button>
  </div>
</template>

<style scoped>
.wsp {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}

.wsp-label {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 3px 8px 3px 12px;
}

.wsp-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 13px;
  background: rgba(10, 20, 40, 0.5);
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.wsp-btn:hover:not(:disabled) {
  color: var(--text);
  border-color: var(--line-strong);
}
.wsp-btn.on {
  color: var(--cyan);
  border-color: rgba(0, 240, 255, 0.55);
  box-shadow: 0 0 16px rgba(0, 240, 255, 0.18);
}
.wsp-btn.empty {
  opacity: 0.4;
  cursor: default;
}

.wsp-count {
  font-size: 10px;
  color: var(--amber);
  border: 1px solid rgba(255, 184, 0, 0.35);
  border-radius: 3px;
  padding: 0 5px;
  line-height: 1.5;
}
.wsp-btn.on .wsp-count {
  color: var(--cyan);
  border-color: rgba(0, 240, 255, 0.4);
}

.wsp.compact {
  gap: 6px;
}
.wsp.compact .wsp-label {
  display: none;
}
.wsp.compact .wsp-btn {
  padding: 4px 10px;
  font-size: 11px;
}

@media (pointer: coarse) {
  .wsp-btn {
    min-height: 40px;
    padding: 8px 12px;
  }
  .wsp.compact .wsp-btn {
    min-height: 36px;
    padding: 6px 10px;
  }
}
</style>
