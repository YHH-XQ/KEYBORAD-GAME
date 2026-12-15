<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Enemy } from '../types'
import TypedWord from './TypedWord.vue'

const props = defineProps<{
  enemy: Enemy
  register: (id: number, el: HTMLElement | null) => void
}>()

const rootEl = ref<HTMLElement | null>(null)

// 阵营按 id 分（视觉差异化）
const faction = computed(() => (props.enemy.id % 2 === 0 ? 'cy' : 'mg'))

onMounted(() => {
  if (rootEl.value) {
    // 初始位置（此后由引擎逐帧直写 transform）
    rootEl.value.style.transform = `translate(${props.enemy.x - 24}px, ${props.enemy.y}px)`
    props.register(props.enemy.id, rootEl.value)
  }
})

onUnmounted(() => {
  props.register(props.enemy.id, null)
})
</script>

<template>
  <div ref="rootEl" class="enemy" :class="[faction, { locked: enemy.locked }]">
    <div class="enemy-label">
      <TypedWord :word="enemy.word" :typed="enemy.typed" size="sm" />
    </div>
    <div class="ship"></div>
  </div>
</template>

<style scoped>
.enemy {
  position: absolute;
  left: 0;
  top: 0;
  width: 48px;
  will-change: transform;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.enemy-label {
  flex: none;
  padding: 2px 8px;
  background: rgba(4, 6, 13, 0.75);
  border-radius: 4px;
  border: 1px solid transparent;
  white-space: nowrap;
}

.ship {
  width: 30px;
  height: 26px;
  clip-path: polygon(50% 100%, 0% 0%, 28% 22%, 50% 6%, 72% 22%, 100% 0%);
}

.cy .ship {
  background: var(--cyan);
  filter: drop-shadow(0 0 6px rgba(0, 240, 255, 0.7));
}
.mg .ship {
  background: var(--magenta);
  filter: drop-shadow(0 0 6px rgba(255, 45, 120, 0.7));
}

/* 锁定目标：琥珀高亮 + 脉冲 */
.enemy.locked .ship {
  background: var(--amber);
  filter: drop-shadow(0 0 10px rgba(255, 184, 0, 0.9));
  animation: lock-pulse 0.5s ease infinite;
}
.enemy.locked .enemy-label {
  border-color: rgba(255, 184, 0, 0.6);
  box-shadow: 0 0 12px rgba(255, 184, 0, 0.25);
}

@keyframes lock-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.12); }
}
</style>
