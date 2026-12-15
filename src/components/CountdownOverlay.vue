<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  countdownLeft: number
  level: number
  quota: number
  timeLimit: number
}>()

const num = computed(() => Math.max(1, Math.ceil(props.countdownLeft)))
</script>

<template>
  <div class="overlay">
    <div class="cd-info">
      <div class="cd-level">LEVEL {{ level }}</div>
      <div class="cd-goal">目标 {{ quota }} · 时限 {{ timeLimit }}s</div>
    </div>
    <div :key="num" class="cd-num hud-num">{{ num }}</div>
    <div class="cd-hint">准备输入…</div>
  </div>
</template>

<style scoped>
.overlay {
  position: absolute;
  inset: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  background: rgba(4, 6, 13, 0.82);
  backdrop-filter: blur(2px);
}

.cd-level {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 20px;
  letter-spacing: 0.4em;
  color: var(--magenta);
  text-shadow: 0 0 14px rgba(255, 45, 120, 0.6);
}
.cd-goal {
  margin-top: 8px;
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.2em;
}

.cd-num {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(64px, 22vh, 120px);
  line-height: 1;
  color: var(--cyan);
  text-shadow: 0 0 30px rgba(0, 240, 255, 0.7), 0 0 90px rgba(0, 240, 255, 0.3);
  animation: pop-in 0.4s cubic-bezier(0.2, 1.6, 0.4, 1);
}

.cd-hint {
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.5em;
  animation: blink-caret 1.2s steps(1) infinite;
}

@media (max-height: 560px) {
  .overlay {
    gap: 6px;
    padding: 8px;
  }
  .cd-level {
    font-size: 15px;
  }
  .cd-goal {
    margin-top: 2px;
    font-size: 11px;
  }
  .cd-hint {
    display: none;
  }
}
</style>
