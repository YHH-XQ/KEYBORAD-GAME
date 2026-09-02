<script setup lang="ts">
import { ref, watch } from 'vue'
import { settings } from '../composables/useSettings'

const props = defineProps<{
  nextKey: string
  /** 错误闪红触发器（递增） */
  errorFlash?: number
  /** 最近一次按错的键 */
  wrongKey?: string
}>()

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']

// 错按闪红：短暂显示后清除，重复错按也能重新触发动画
const flashKey = ref('')
let flashTimer = 0
watch(
  () => props.errorFlash,
  () => {
    if (!props.wrongKey) return
    flashKey.value = ''
    clearTimeout(flashTimer)
    requestAnimationFrame(() => {
      flashKey.value = props.wrongKey ?? ''
      flashTimer = window.setTimeout(() => (flashKey.value = ''), 300)
    })
  },
)
</script>

<template>
  <div v-if="settings.keyboardOn" class="vkb" aria-hidden="true">
    <div
      v-for="(row, ri) in ROWS"
      :key="ri"
      class="vkb-row"
      :style="{ marginLeft: ri * 18 + 'px' }"
    >
      <div
        v-for="k in row"
        :key="k"
        class="vkb-key"
        :class="{
          next: k === nextKey,
          wrong: k === flashKey,
        }"
      >
        {{ k }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.vkb {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 0 16px;
  user-select: none;
}

.vkb-row {
  display: flex;
  gap: 6px;
}

.vkb-key {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--dim);
  background: rgba(10, 20, 40, 0.55);
  border: 1px solid rgba(90, 115, 144, 0.25);
  border-radius: 6px;
  box-shadow: 0 2px 0 rgba(90, 115, 144, 0.2);
  transition: color 0.12s, border-color 0.12s, box-shadow 0.12s, background 0.12s;
}

.vkb-key.next {
  color: var(--cyan);
  border-color: var(--cyan);
  background: rgba(0, 240, 255, 0.1);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.35), 0 2px 0 rgba(0, 240, 255, 0.3);
  animation: key-pulse 0.9s ease infinite;
}

.vkb-key.wrong {
  animation: key-wrong 0.28s ease;
}

@keyframes key-pulse {
  0%, 100% { transform: translateY(0); box-shadow: 0 0 10px rgba(0, 240, 255, 0.3), 0 2px 0 rgba(0, 240, 255, 0.3); }
  50% { transform: translateY(2px); box-shadow: 0 0 20px rgba(0, 240, 255, 0.6), 0 1px 0 rgba(0, 240, 255, 0.3); }
}

@keyframes key-wrong {
  0% { color: var(--err); border-color: var(--err); background: rgba(255, 56, 96, 0.2); transform: translateY(2px); }
  100% { transform: translateY(0); }
}
</style>
