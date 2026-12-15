<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch, computed } from 'vue'
import type { useShootingMode } from '../composables/useShootingMode'
import EnemyShip from './EnemyShip.vue'

type ShootingEngine = ReturnType<typeof useShootingMode>

const props = defineProps<{
  engine: ShootingEngine
  lockedMeaning?: string
  lockedWord?: string
  /** 当前锁定目标是否已收藏 */
  favorited?: boolean
}>()

const emit = defineEmits<{ toggleFavorite: [] }>()

const containerEl = ref<HTMLElement | null>(null)
const shaking = ref(false)
let shakeTimer = 0

// 尺寸同步给引擎
let ro: ResizeObserver | null = null
onMounted(() => {
  const el = containerEl.value
  if (!el) return
  const sync = () => props.engine.setArenaSize(el.clientWidth, el.clientHeight)
  sync()
  ro = new ResizeObserver(sync)
  ro.observe(el)
})
onUnmounted(() => {
  ro?.disconnect()
  clearTimeout(shakeTimer)
})

// 被击中 → 竞技场震屏
watch(
  () => props.engine.shake.value,
  () => {
    shaking.value = true
    clearTimeout(shakeTimer)
    shakeTimer = window.setTimeout(() => (shaking.value = false), 320)
  },
)

// 激光几何
function laserStyle(l: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = l.x2 - l.x1
  const dy = l.y2 - l.y1
  const len = Math.hypot(dx, dy)
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  return {
    left: l.x1 + 'px',
    top: l.y1 + 'px',
    width: len + 'px',
    transform: `rotate(${angle}deg)`,
  }
}

const showKillHint = computed(() => props.engine.status.value === 'playing')
</script>

<template>
  <div ref="containerEl" class="arena" :class="{ shaking }">
    <!-- 双层星空 -->
    <div class="stars stars-far"></div>
    <div class="stars stars-near"></div>

    <!-- 击杀线 -->
    <div class="kill-line" title=""></div>

    <!-- 锁定目标的中文释义 + 收藏 -->
    <div v-if="lockedMeaning" class="locked-row">
      <span class="locked-meaning">{{ lockedMeaning }}</span>
      <button
        class="fav-btn"
        :class="{ on: favorited }"
        type="button"
        :title="favorited ? '取消收藏' : '收藏锁定单词'"
        @mousedown.prevent
        @click="emit('toggleFavorite')"
      >
        {{ favorited ? '★' : '☆' }}
      </button>
    </div>

    <!-- 敌人 -->
    <EnemyShip
      v-for="e in engine.enemies.value"
      :key="e.id"
      :enemy="e"
      :register="engine.registerEnemyEl"
    />

    <!-- 激光 -->
    <div v-for="l in engine.lasers.value" :key="l.id" class="laser" :style="laserStyle(l)"></div>

    <!-- 爆炸 -->
    <div
      v-for="ex in engine.explosions.value"
      :key="ex.id"
      class="explosion"
      :style="{ left: ex.x - 30 + 'px', top: ex.y - 30 + 'px' }"
    >
      <span class="ring"></span>
      <span v-for="i in 6" :key="i" class="spark" :style="{ '--i': i }"></span>
    </div>

    <!-- 玩家飞船 -->
    <div class="player">
      <div class="player-ship"></div>
      <div class="player-exhaust"></div>
    </div>

    <div v-if="showKillHint" class="mode-hint">输入敌舰单词的首字母锁定目标</div>
  </div>
</template>

<style scoped>
.arena {
  position: relative;
  flex: 1;
  overflow: hidden;
  min-height: 0;
}
.arena.shaking {
  animation: shake 0.3s ease;
}

/* 星空 */
.stars {
  position: absolute;
  inset: -100% 0 0 0;
  background-image:
    radial-gradient(1px 1px at 20% 30%, rgba(255, 255, 255, 0.7), transparent),
    radial-gradient(1px 1px at 60% 70%, rgba(200, 240, 255, 0.5), transparent),
    radial-gradient(2px 2px at 80% 20%, rgba(255, 255, 255, 0.6), transparent),
    radial-gradient(1px 1px at 40% 85%, rgba(180, 220, 255, 0.5), transparent),
    radial-gradient(1px 1px at 90% 55%, rgba(255, 255, 255, 0.4), transparent),
    radial-gradient(1.5px 1.5px at 10% 65%, rgba(220, 240, 255, 0.5), transparent),
    radial-gradient(1px 1px at 50% 10%, rgba(255, 255, 255, 0.5), transparent),
    radial-gradient(1px 1px at 30% 50%, rgba(200, 230, 255, 0.4), transparent);
  background-size: 100% 100%;
  height: 200%;
}
.stars-far {
  opacity: 0.5;
  animation: star-scroll 14s linear infinite;
}
.stars-near {
  opacity: 0.8;
  animation: star-scroll 7s linear infinite;
}

@keyframes star-scroll {
  from { transform: translateY(0); }
  to { transform: translateY(-50%); }
}

/* 击杀线（距底部 104px = 船体 + 40px 缓冲） */
.kill-line {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 104px;
  border-top: 1px dashed rgba(255, 45, 120, 0.35);
  pointer-events: none;
}

/* 锁定目标释义（击杀线上方） */
.locked-row {
  position: absolute;
  left: 50%;
  bottom: 114px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 76%;
  z-index: 7;
}
.locked-meaning {
  font-size: 13px;
  letter-spacing: 0.1em;
  color: var(--amber);
  text-shadow: 0 0 12px rgba(255, 184, 0, 0.35);
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fav-btn {
  flex: none;
  width: 26px;
  height: 26px;
  background: rgba(10, 20, 40, 0.65);
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--dim);
  font-size: 14px;
  cursor: pointer;
  pointer-events: auto;
  transition: color 0.15s, border-color 0.15s;
}
.fav-btn:hover {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.5);
}
.fav-btn.on {
  color: var(--amber);
  border-color: rgba(255, 184, 0, 0.55);
}

/* 激光 */
.laser {
  position: absolute;
  height: 3px;
  transform-origin: 0 50%;
  background: linear-gradient(90deg, var(--cyan), var(--magenta));
  box-shadow: 0 0 10px var(--cyan), 0 0 18px rgba(255, 45, 120, 0.5);
  border-radius: 2px;
  animation: laser-fade 0.13s linear forwards;
  pointer-events: none;
  z-index: 5;
}

/* 爆炸 */
.explosion {
  position: absolute;
  width: 60px;
  height: 60px;
  pointer-events: none;
  z-index: 6;
}
.ring {
  position: absolute;
  inset: 0;
  border: 2px solid var(--amber);
  border-radius: 50%;
  animation: ring-expand 0.5s ease-out forwards;
}
.spark {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 4px;
  height: 4px;
  background: var(--amber);
  border-radius: 50%;
  box-shadow: 0 0 6px rgba(255, 184, 0, 0.9);
  animation: spark-fly 0.5s ease-out forwards;
  --i: 0;
}
.spark:nth-child(2) { --i: 0; }
.spark:nth-child(3) { --i: 1; }
.spark:nth-child(4) { --i: 2; }
.spark:nth-child(5) { --i: 3; }
.spark:nth-child(6) { --i: 4; }
.spark:nth-child(7) { --i: 5; }

/* 玩家 */
.player {
  position: absolute;
  left: 50%;
  bottom: 44px;
  transform: translateX(-50%);
  width: 48px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  z-index: 4;
}
.player-ship {
  width: 40px;
  height: 36px;
  background: var(--cyan);
  clip-path: polygon(50% 0%, 100% 100%, 50% 78%, 0% 100%);
  filter: drop-shadow(0 0 10px rgba(0, 240, 255, 0.8));
}
.player-exhaust {
  position: absolute;
  bottom: -10px;
  left: 50%;
  transform: translateX(-50%);
  width: 10px;
  height: 14px;
  background: linear-gradient(to bottom, var(--amber), transparent);
  border-radius: 50%;
  animation: exhaust 0.32s ease infinite alternate;
}

.mode-hint {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.25em;
  opacity: 0.7;
  pointer-events: none;
}

@keyframes laser-fade {
  from { opacity: 1; filter: brightness(1.6); }
  to { opacity: 0; }
}
@keyframes ring-expand {
  from { transform: scale(0.2); opacity: 1; }
  to { transform: scale(1.6); opacity: 0; }
}
@keyframes spark-fly {
  from { transform: translate(0, 0) scale(1); opacity: 1; }
  to {
    transform: translate(
        calc(cos((var(--i) * 60deg) * 1) * 26px),
        calc(sin((var(--i) * 60deg) * 1) * 26px)
      )
      scale(0.3);
    opacity: 0;
  }
}
@keyframes exhaust {
  from { transform: translateX(-50%) scaleY(0.6); opacity: 0.7; }
  to { transform: translateX(-50%) scaleY(1.3); opacity: 1; }
}

@media (max-width: 600px) {
  /* 提示不再折成“锁定目 / 标” */
  .mode-hint {
    top: 8px;
    max-width: 72%;
    font-size: 10px;
    letter-spacing: 0.08em;
    line-height: 1.5;
    text-align: center;
  }
  .locked-row {
    max-width: 86%;
    bottom: 112px;
    gap: 6px;
  }
  .locked-meaning {
    font-size: 12px;
  }
  .fav-btn {
    width: 40px;
    height: 40px;
    font-size: 16px;
  }
}

/* 横屏矮屏：舞台高度有限，隐藏顶部提示 */
@media (max-height: 560px) {
  .mode-hint {
    display: none;
  }
}
</style>
