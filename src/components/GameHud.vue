<script setup lang="ts">
import { computed, watch, ref } from 'vue'
import type { HudState } from '../types'

const props = defineProps<{
  hud: HudState
  /** 答错复盘等待确认期间，读秒已冻结 */
  timerPaused?: boolean
}>()

const timerPct = computed(() =>
  props.hud.timeLimit > 0 ? (props.hud.timeLeft / props.hud.timeLimit) * 100 : 0,
)
const timerLow = computed(() => !props.timerPaused && timerPct.value < 25)
const quotaPct = computed(() =>
  props.hud.quotaTotal > 0 ? (props.hud.quotaDone / props.hud.quotaTotal) * 100 : 0,
)
const showLives = computed(() => Number.isFinite(props.hud.lives))

// 倍率档位变化时的 HUD 闪焰
const flare = ref(0)
watch(
  () => props.hud.multiplier,
  (m, old) => {
    if (m !== old) flare.value++
  },
)
</script>

<template>
  <div class="hud panel">
    <!-- 左：分数 / 关卡配额 -->
    <div class="hud-block">
      <div class="hud-label">SCORE 得分</div>
      <div class="hud-score hud-num">{{ hud.score.toLocaleString() }}</div>
      <div class="quota">
        <span class="quota-text">LV.{{ hud.level }} 配额 {{ hud.quotaDone }}/{{ hud.quotaTotal }}</span>
        <div class="quota-bar">
          <div class="quota-fill" :style="{ width: quotaPct + '%' }"></div>
        </div>
      </div>
    </div>

    <!-- 中：计时条 -->
    <div class="hud-block hud-center">
      <div class="hud-label" :class="{ low: timerLow }">
        TIME {{ hud.timeLeft.toFixed(1) }}s
        <span v-if="timerPaused" class="timer-paused">· 已暂停</span>
      </div>
      <div class="timer-bar" :class="{ low: timerLow }">
        <div class="timer-fill" :class="{ low: timerLow }" :style="{ width: timerPct + '%' }"></div>
      </div>
      <div class="hud-stats">
        <span class="stat"><span class="hud-num">{{ hud.wpm }}</span> WPM</span>
        <span class="stat-sep">|</span>
        <span class="stat">准确率 <span class="hud-num">{{ Math.round(hud.accuracy * 100) }}%</span></span>
      </div>
    </div>

    <!-- 右：连击 / 生命 -->
    <div class="hud-block hud-right">
      <div class="hud-label">COMBO 连击</div>
      <div class="combo" :key="flare">
        <span class="combo-num hud-num" :class="{ hot: hud.multiplier >= 2 }">×{{ hud.multiplier }}</span>
        <span class="combo-count">{{ hud.combo }}</span>
      </div>
      <div v-if="showLives" class="lives" aria-label="生命">
        <span v-for="i in 3" :key="i" class="heart" :class="{ lost: i > hud.lives }">♥</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hud {
  display: flex;
  align-items: stretch;
  gap: 16px;
  padding: 12px 20px;
}

.hud-block {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.hud-center {
  flex: 1.4;
  justify-content: center;
}
.hud-right {
  align-items: flex-end;
  text-align: right;
}

.hud-label {
  font-size: 10px;
  letter-spacing: 0.3em;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hud-label.low {
  color: var(--err);
  animation: blink-caret 0.5s steps(1) infinite;
}
.timer-paused {
  color: var(--amber);
  letter-spacing: 0.12em;
}

.hud-score {
  font-size: 30px;
  color: var(--cyan);
  text-shadow: 0 0 12px rgba(0, 240, 255, 0.6);
  line-height: 1.1;
}

/* 计时条 */
.timer-bar {
  height: 10px;
  border: 1px solid var(--line);
  border-radius: 5px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.35);
}
.timer-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--cyan), rgba(0, 240, 255, 0.5));
  box-shadow: 0 0 10px rgba(0, 240, 255, 0.5);
  transition: width 0.15s linear;
}
.timer-fill.low,
.timer-bar.low {
  animation: timer-pulse 0.6s ease infinite;
}
.timer-fill.low {
  background: linear-gradient(90deg, var(--err), rgba(255, 56, 96, 0.5));
  box-shadow: 0 0 10px rgba(255, 56, 96, 0.6);
}

.hud-stats {
  font-size: 11px;
  color: var(--dim);
  display: flex;
  gap: 8px;
  justify-content: center;
}
.hud-stats .hud-num {
  color: var(--text);
}
.stat-sep {
  opacity: 0.4;
}

/* 配额 */
.quota-text {
  font-size: 11px;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.quota-bar {
  height: 5px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.35);
  overflow: hidden;
  border: 1px solid rgba(90, 115, 144, 0.25);
}
.quota-fill {
  height: 100%;
  background: var(--amber);
  box-shadow: 0 0 8px rgba(255, 184, 0, 0.5);
  transition: width 0.2s ease;
}

/* 连击 */
.combo {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.combo-num {
  font-size: 24px;
  color: var(--text);
  text-shadow: 0 0 8px rgba(200, 230, 255, 0.4);
  animation: flare 0.35s ease;
}
.combo-num.hot {
  color: var(--amber);
  text-shadow: 0 0 14px rgba(255, 184, 0, 0.8);
}
.combo-count {
  font-size: 13px;
  color: var(--dim);
}

/* 生命 */
.lives {
  display: flex;
  gap: 4px;
  font-size: 16px;
}
.heart {
  color: var(--magenta);
  text-shadow: 0 0 8px rgba(255, 45, 120, 0.7);
  transition: opacity 0.2s, transform 0.2s;
}
.heart.lost {
  color: var(--dim);
  opacity: 0.35;
  text-shadow: none;
  transform: scale(0.85);
}

@keyframes timer-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

@media (max-width: 600px) {
  .hud {
    gap: 8px;
    padding: 8px 10px;
  }
  .hud-score {
    font-size: 22px;
  }
  .hud-label {
    font-size: 9px;
    letter-spacing: 0.16em;
  }
  .hud-stats {
    font-size: 10px;
    gap: 4px;
  }
  .combo-num {
    font-size: 20px;
  }
}

/* 横屏矮屏：HUD 压缩成单行信息密度，给舞台留高度 */
@media (max-height: 560px) {
  .hud {
    gap: 10px;
    padding: 5px 10px;
    align-items: center;
  }
  .hud-block {
    gap: 2px;
  }
  .hud-score {
    font-size: 17px;
  }
  .hud-label {
    font-size: 8px;
    letter-spacing: 0.12em;
  }
  .timer-bar {
    height: 6px;
  }
  .quota-bar {
    height: 3px;
  }
  .hud-stats {
    font-size: 9px;
    gap: 4px;
  }
  .combo-num {
    font-size: 15px;
  }
  .lives {
    font-size: 13px;
  }
  .quota-text {
    font-size: 9px;
  }
}
</style>
