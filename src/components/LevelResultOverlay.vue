<script setup lang="ts">
import type { StudyMissed } from '../types'

defineProps<{
  level: number
  base: number
  timeBonus: number
  total: number
  /** 背单词模式：本局错词（word + 释义） */
  missed?: StudyMissed[]
}>()

const emit = defineEmits<{ next: [] }>()

/** 面板最多展示的错词条数 */
const MISSED_MAX = 4
</script>

<template>
  <div class="overlay">
    <div class="panel lr" :class="{ wide: missed && missed.length }">
      <div class="lr-title">LEVEL {{ level }} CLEAR</div>
      <div class="lr-sub">第 {{ level }} 关通过</div>

      <div class="lr-rows">
        <div class="lr-row">
          <span>本关得分</span>
          <span class="hud-num lr-val">{{ base.toLocaleString() }}</span>
        </div>
        <div class="lr-row lr-bonus">
          <span>时间奖励</span>
          <span class="hud-num lr-val">+{{ timeBonus.toLocaleString() }}</span>
        </div>
        <div class="lr-row lr-total">
          <span>总分</span>
          <span class="hud-num lr-val">{{ total.toLocaleString() }}</span>
        </div>
      </div>

      <div v-if="missed && missed.length" class="lr-missed">
        <div class="lr-missed-title">错词回顾（{{ missed.length }}）</div>
        <div v-for="m in missed.slice(-MISSED_MAX)" :key="m.word" class="lr-missed-row">
          <span class="lr-missed-word">{{ m.word }}</span>
          <span class="lr-missed-meaning">{{ m.meaning }}</span>
        </div>
      </div>

      <button class="btn-neon lr-next" type="button" @click="emit('next')">
        点击 / 按 ENTER 继续 ▶
      </button>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: absolute;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  background: rgba(4, 6, 13, 0.78);
  backdrop-filter: blur(2px);
}

.lr {
  width: min(380px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 34px 36px 28px;
  text-align: center;
  animation: pop-in 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
}
.lr.wide {
  width: min(480px, 100%);
}

/* 错词回顾 */
.lr-missed {
  margin: 0 0 18px;
  border-top: 1px dashed var(--line);
  padding-top: 14px;
}
.lr-missed-title {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--err);
  margin-bottom: 10px;
}
.lr-missed-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  font-size: 13px;
  padding: 3px 4px;
}
.lr-missed-word {
  color: var(--text);
  font-size: 14px;
}
.lr-missed-meaning {
  color: var(--dim);
  font-size: 12px;
  text-align: right;
}

.lr-title {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: 26px;
  letter-spacing: 0.2em;
  color: var(--ok);
  text-shadow: 0 0 16px rgba(61, 255, 139, 0.7);
}
.lr-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.3em;
}

.lr-rows {
  margin: 26px 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lr-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 14px;
  color: var(--dim);
  padding: 0 6px;
}
.lr-val {
  font-size: 18px;
  color: var(--text);
}
.lr-bonus .lr-val {
  color: var(--amber);
  text-shadow: 0 0 10px rgba(255, 184, 0, 0.5);
}
.lr-total {
  border-top: 1px dashed var(--line);
  padding-top: 12px;
}
.lr-total .lr-val {
  font-size: 24px;
  color: var(--cyan);
  text-shadow: 0 0 12px rgba(0, 240, 255, 0.6);
}

.lr-next {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  cursor: pointer;
  animation: blink-caret 1.4s steps(1) infinite;
}

@media (max-width: 600px) {
  .lr {
    padding: 20px 16px 16px;
  }
  .lr-title {
    font-size: 22px;
    letter-spacing: 0.12em;
  }
  .lr-rows {
    margin: 14px 0;
    gap: 8px;
  }
  .lr-missed {
    margin-bottom: 12px;
    padding-top: 10px;
  }
  .lr-missed-row {
    gap: 10px;
    font-size: 12px;
  }
  .lr-next {
    min-height: 44px;
  }
}

/* 横屏矮屏：去掉次要说明，优先保证「继续」可达 */
@media (max-height: 560px) {
  .lr {
    padding: 12px 16px 10px;
  }
  .lr-sub,
  .lr-missed-title {
    display: none;
  }
  .lr-rows {
    margin: 8px 0;
    gap: 4px;
  }
  .lr-title {
    font-size: 20px;
  }
}
</style>
