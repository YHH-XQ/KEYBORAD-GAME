<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import type { BestRecord, GameMode } from '../types'

defineProps<{
  mode: GameMode
  record: BestRecord
  isBest: boolean
}>()

const emit = defineEmits<{ replay: []; home: [] }>()

const MODE_LABEL: Record<GameMode, string> = {
  word: '单词闯关',
  study: '背单词',
  meaning: '英译中',
  shooting: '射击闯关',
}

// Enter = 再来一局
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') emit('replay')
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="result">
    <div class="r-head" :class="{ record: isBest }">
      <div class="r-tag">GAME OVER · {{ MODE_LABEL[mode] }}</div>
      <h2 class="r-title">{{ isBest ? 'NEW RECORD!' : '任务结束' }}</h2>
      <p class="r-reason">止步第 {{ record.level }} 关</p>
    </div>

    <div class="panel r-board">
      <div class="r-score-label">FINAL SCORE</div>
      <div class="r-score hud-num">{{ record.score.toLocaleString() }}</div>

      <div class="r-stats">
        <div class="r-stat">
          <div class="r-stat-val hud-num">{{ record.wpm }}</div>
          <div class="r-stat-name">WPM 词速</div>
        </div>
        <div class="r-stat">
          <div class="r-stat-val hud-num">{{ Math.round(record.accuracy * 100) }}%</div>
          <div class="r-stat-name">ACCURACY 准确率</div>
        </div>
        <div class="r-stat">
          <div class="r-stat-val hud-num">{{ record.level }}</div>
          <div class="r-stat-name">LEVEL 关卡</div>
        </div>
      </div>
    </div>

    <div class="r-actions">
      <button class="btn-neon" @click="emit('replay')">再来一局 <span class="r-key">ENTER</span></button>
      <button class="btn-neon btn-neon--magenta" @click="emit('home')">返回主页</button>
    </div>
  </div>
</template>

<style scoped>
.result {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  justify-content: safe center;
  gap: 34px;
  padding: 24px;
  overflow-y: auto;
}

.r-head {
  text-align: center;
}
.r-tag {
  font-size: 11px;
  letter-spacing: 0.5em;
  color: var(--dim);
}
.r-title {
  margin-top: 12px;
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(30px, 5vw, 52px);
  letter-spacing: 0.08em;
  color: var(--text);
  text-shadow: 0 0 18px rgba(200, 230, 255, 0.3);
}
.r-head.record .r-title {
  color: var(--amber);
  text-shadow: 0 0 20px rgba(255, 184, 0, 0.7), 0 0 60px rgba(255, 184, 0, 0.3);
  animation: record-pulse 1.4s ease infinite;
}
.r-reason {
  margin-top: 10px;
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.2em;
}

.r-board {
  width: min(480px, 92vw);
  padding: 30px 36px;
  text-align: center;
}
.r-score-label {
  font-size: 10px;
  letter-spacing: 0.5em;
  color: var(--dim);
}
.r-score {
  font-size: 56px;
  color: var(--cyan);
  text-shadow: 0 0 22px rgba(0, 240, 255, 0.6);
  line-height: 1.2;
}

.r-stats {
  margin-top: 24px;
  display: flex;
  justify-content: space-around;
  border-top: 1px dashed var(--line);
  padding-top: 20px;
}
.r-stat-val {
  font-size: 26px;
  color: var(--text);
}
.r-stat-name {
  margin-top: 4px;
  font-size: 10px;
  letter-spacing: 0.25em;
  color: var(--dim);
}

.r-actions {
  display: flex;
  gap: 18px;
}
.r-key {
  font-size: 10px;
  opacity: 0.7;
  margin-left: 6px;
}

@keyframes record-pulse {
  0%, 100% { filter: brightness(1); }
  50% { filter: brightness(1.35); }
}

@media (pointer: coarse) {
  /* 触屏没有物理 Enter，去掉按键提示 */
  .r-key {
    display: none;
  }
}

@media (max-width: 600px) {
  .result {
    justify-content: flex-start;
    gap: 20px;
    padding: max(24px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px))
      max(20px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
  }
  .r-title {
    font-size: clamp(26px, 8vw, 40px);
  }
  .r-board {
    width: 100%;
    padding: 18px 16px;
  }
  .r-score {
    font-size: clamp(36px, 12vw, 56px);
  }
  .r-stats {
    margin-top: 14px;
    padding-top: 12px;
  }
  .r-stat-val {
    font-size: 22px;
  }
  .r-actions {
    width: 100%;
    flex-direction: column;
    gap: 10px;
  }
  .r-actions .btn-neon {
    width: 100%;
    min-height: 44px;
  }
}

@media (max-height: 560px) {
  .result {
    justify-content: flex-start;
    gap: 10px;
    padding: max(10px, env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px))
      max(10px, env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px));
  }
  .r-title {
    margin-top: 4px;
    font-size: clamp(22px, 4vw, 34px);
  }
  .r-reason {
    margin-top: 4px;
  }
  .r-board {
    padding: 10px 14px;
  }
  .r-score {
    font-size: 34px;
  }
  .r-stats {
    margin-top: 8px;
    padding-top: 8px;
  }
  .r-actions {
    flex-direction: row;
    justify-content: center;
  }
  .r-actions .btn-neon {
    width: auto;
    min-height: 36px;
    padding: 0.5em 1.1em;
  }
}
</style>
