<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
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
let flashRaf = 0
watch(
  () => props.errorFlash,
  () => {
    if (!props.wrongKey) return
    flashKey.value = ''
    clearTimeout(flashTimer)
    cancelAnimationFrame(flashRaf)
    flashRaf = requestAnimationFrame(() => {
      flashKey.value = props.wrongKey ?? ''
      flashTimer = window.setTimeout(() => (flashKey.value = ''), 300)
    })
  },
)
onUnmounted(() => {
  clearTimeout(flashTimer)
  cancelAnimationFrame(flashRaf)
})

/** 点虚拟键 = 向页面派发一次相同字母的 keydown，复用现有键盘引擎 */
function press(k: string) {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: k,
      code: 'Key' + k.toUpperCase(),
      bubbles: true,
    }),
  )
}

/**
 * 读屏 / 辅助开关“双击激活”只合成 click（detail === 0），
 * 触摸与鼠标走 pointerdown（detail > 0），这里避免重复派发。
 */
function onClick(e: MouseEvent, k: string) {
  if (e.detail === 0) press(k)
}
</script>

<template>
  <div v-if="settings.keyboardOn" class="vkb" role="group" aria-label="虚拟键盘">
    <div
      v-for="(row, ri) in ROWS"
      :key="ri"
      class="vkb-row"
      :style="{ '--ri': ri }"
    >
      <div
        v-for="k in row"
        :key="k"
        class="vkb-key"
        :class="{
          next: k === nextKey,
          wrong: k === flashKey,
        }"
        role="button"
        tabindex="0"
        :aria-label="`输入字母 ${k}`"
        @pointerdown.prevent="press(k)"
        @click="onClick($event, k)"
        @contextmenu.prevent
        @keydown.enter.stop.prevent="press(k)"
        @keydown.space.stop.prevent="press(k)"
      >
        {{ k }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.vkb {
  --vk-gap: clamp(2px, 0.9vw, 6px);
  --vk-key: clamp(
    20px,
    calc((100vw - 28px - var(--vk-gap) * 9) / 10),
    38px
  );
  --vk-indent: calc(var(--vk-key) * 0.45);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--vk-gap);
  width: 100%;
  padding: 8px 10px 12px;
  overflow: hidden;
  flex: none;
  user-select: none;
}

.vkb-row {
  display: flex;
  gap: var(--vk-gap);
  margin-left: calc(var(--ri) * var(--vk-indent));
}

.vkb-key {
  width: var(--vk-key);
  height: var(--vk-key);
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(11px, calc(var(--vk-key) * 0.4), 14px);
  color: var(--dim);
  background: rgba(10, 20, 40, 0.55);
  border: 1px solid rgba(90, 115, 144, 0.25);
  border-radius: 6px;
  box-shadow: 0 2px 0 rgba(90, 115, 144, 0.2);
  cursor: pointer;
  touch-action: manipulation;
  transition: color 0.12s, border-color 0.12s, box-shadow 0.12s, background 0.12s,
    transform 0.08s;
}

.vkb-key:active {
  transform: translateY(2px);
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

@media (max-width: 600px) {
  .vkb {
    --vk-gap: clamp(3px, 1vw, 6px);
    --vk-key: clamp(
      28px,
      calc((100vw - 28px - var(--vk-gap) * 9) / 10),
      48px
    );
    --vk-key-h: clamp(44px, 13vw, 56px);
    gap: clamp(4px, 1.2vw, 7px);
    padding: 10px 6px max(10px, env(safe-area-inset-bottom, 0px));
    background: rgba(4, 8, 18, 0.92);
    border-top: 1px solid var(--line);
    border-radius: 14px 14px 0 0;
    box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.45);
  }

  .vkb-key {
    height: var(--vk-key-h);
    font-size: clamp(16px, 5vw, 20px);
    border-radius: 8px;
  }
}

/* 横屏矮屏：键盘在右侧竖列，键宽按 360px 栏宽计算，避免溢出与过高压榨 */
@media (orientation: landscape) and (max-height: 560px) {
  .vkb {
    --vk-gap: 4px;
    --vk-key: 30px;
    --vk-key-h: 34px;
    padding: 8px 6px;
    background: rgba(4, 8, 18, 0.92);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .vkb-row {
    margin-left: calc(var(--ri) * 10px);
  }
  .vkb-key {
    height: var(--vk-key-h);
    font-size: 14px;
    border-radius: 7px;
  }
}

/* 竖屏矮屏（如 360x640）：压缩键高，给舞台让高度 */
@media (orientation: portrait) and (max-height: 680px) and (max-width: 600px) {
  .vkb {
    --vk-key-h: 40px;
  }
}
</style>
