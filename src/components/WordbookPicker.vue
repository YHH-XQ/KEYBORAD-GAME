<script setup lang="ts">
import { WORDBOOKS } from '../data/wordbooks'
import {
  currentWordbook,
  switchWordbook,
  wordbookError,
  wordbookLoading,
} from '../composables/useWordbook'

defineProps<{ compact?: boolean }>()

function pick(id: string): void {
  if (wordbookLoading.value || id === currentWordbook.value) return
  void switchWordbook(id)
}

function onSelect(e: Event): void {
  pick((e.target as HTMLSelectElement).value)
}
</script>

<template>
  <div class="wbp" :class="{ compact }">
    <span class="wbp-label">词库</span>

    <!-- 紧凑场景（自由练习顶栏）：下拉选择，词库再多也不占高度 -->
    <select
      v-if="compact"
      class="wbp-select"
      :value="currentWordbook"
      :disabled="wordbookLoading"
      aria-label="切换词库"
      :title="wordbookLoading ? '词库加载中…' : '切换词库'"
      @change="onSelect"
    >
      <option v-for="b in WORDBOOKS" :key="b.id" :value="b.id">
        {{ b.name }} · {{ b.wordCount }} 词
      </option>
    </select>

    <!-- 选关 / 选玩法页：横向换行的词库标签 -->
    <div v-else class="wbp-list" role="group" aria-label="切换词库">
      <button
        v-for="b in WORDBOOKS"
        :key="b.id"
        type="button"
        class="wbp-btn"
        :class="{ on: currentWordbook === b.id }"
        :disabled="wordbookLoading"
        :aria-pressed="currentWordbook === b.id"
        :title="`${b.name} · ${b.desc}（${b.wordCount} 词，3–10 字母可出题 ${b.usableCount}）`"
        @click="pick(b.id)"
      >
        <span class="wbp-name">{{ b.shortName }}</span>
        <span class="wbp-count">{{ b.wordCount }}</span>
      </button>
    </div>

    <span v-if="wordbookLoading" class="wbp-status">加载中…</span>
    <span v-else-if="wordbookError" class="wbp-status err">{{ wordbookError }}</span>
  </div>
</template>

<style scoped>
.wbp {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  max-width: 100%;
}

.wbp-label {
  flex: none;
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 3px 8px 3px 12px;
}

.wbp-list {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  justify-content: center;
  max-width: 100%;
}

.wbp-btn {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 11px;
  background: rgba(10, 20, 40, 0.5);
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.wbp-btn:hover:not(:disabled) {
  color: var(--text);
  border-color: var(--line-strong);
}
.wbp-btn.on {
  color: var(--cyan);
  border-color: rgba(0, 240, 255, 0.55);
  box-shadow: 0 0 16px rgba(0, 240, 255, 0.18);
}
.wbp-btn:disabled {
  opacity: 0.55;
  cursor: wait;
}
.wbp-count {
  font-size: 10px;
  color: var(--amber);
  opacity: 0.85;
}
.wbp-btn.on .wbp-count {
  color: var(--cyan);
}

/* 紧凑下拉 */
.wbp-select {
  min-height: 34px;
  max-width: min(230px, 62vw);
  padding: 5px 10px;
  background: rgba(10, 20, 40, 0.7);
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--cyan);
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  cursor: pointer;
  color-scheme: dark;
  transition: border-color 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.wbp-select:hover:not(:disabled) {
  border-color: var(--line-strong);
}
.wbp-select:focus-visible {
  outline: none;
  border-color: rgba(0, 240, 255, 0.55);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.2);
}
.wbp-select:disabled {
  opacity: 0.55;
  cursor: wait;
}
.wbp-select option {
  background: var(--panel-solid);
  color: var(--text);
}

.wbp-status {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--amber);
}
.wbp-status.err {
  color: var(--err);
}

.wbp.compact {
  gap: 6px;
}
.wbp.compact .wbp-label {
  letter-spacing: 0.2em;
  padding: 2px 6px 2px 8px;
  font-size: 9px;
}

@media (pointer: coarse) {
  .wbp-btn {
    min-height: 40px;
    padding: 8px 12px;
  }
  .wbp-select {
    min-height: 40px;
    font-size: 13px;
  }
}

@media (max-width: 600px) {
  .wbp:not(.compact) .wbp-label {
    display: none;
  }
  .wbp-list {
    gap: 5px;
  }
  .wbp-btn {
    padding: 6px 9px;
    font-size: 11px;
    gap: 0;
  }
  /* 窄屏标签只显示简称，词数放 title，避免 11 本词库占太多行 */
  .wbp-btn .wbp-count {
    display: none;
  }
  .wbp-select {
    font-size: 12px;
    max-width: 66vw;
  }
}
</style>
