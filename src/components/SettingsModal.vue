<script setup lang="ts">
import { settings } from '../composables/useSettings'

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal panel">
      <h2 class="modal-title">设置</h2>

      <label class="setting-row">
        <span class="setting-info">
          <span class="setting-name">音效</span>
          <span class="setting-desc">按键 / 过关 / 爆炸等合成音效</span>
        </span>
        <button
          class="toggle"
          role="switch"
          :aria-checked="settings.soundOn"
          :class="{ on: settings.soundOn }"
          @click="settings.soundOn = !settings.soundOn"
        >
          <span class="toggle-knob"></span>
          <span class="toggle-state">{{ settings.soundOn ? 'ON' : 'OFF' }}</span>
        </button>
      </label>

      <label class="setting-row">
        <span class="setting-info">
          <span class="setting-name">虚拟键盘提示</span>
          <span class="setting-desc">屏幕键盘高亮下一个要按的按键</span>
        </span>
        <button
          class="toggle"
          role="switch"
          :aria-checked="settings.keyboardOn"
          :class="{ on: settings.keyboardOn }"
          @click="settings.keyboardOn = !settings.keyboardOn"
        >
          <span class="toggle-knob"></span>
          <span class="toggle-state">{{ settings.keyboardOn ? 'ON' : 'OFF' }}</span>
        </button>
      </label>

      <button class="btn-neon modal-close" @click="emit('close')">关 闭</button>
    </div>
  </div>
</template>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 800;
  background: rgba(2, 4, 10, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(3px);
}

.modal {
  width: min(430px, 92vw);
  padding: 28px 28px 24px;
}

.modal-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 18px;
  letter-spacing: 0.3em;
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.5);
  margin-bottom: 22px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 14px 4px;
  border-bottom: 1px dashed var(--line);
}
.setting-row:last-of-type {
  border-bottom: none;
}

.setting-name {
  display: block;
  font-size: 14px;
  color: var(--text);
  margin-bottom: 4px;
}
.setting-desc {
  display: block;
  font-size: 11px;
  color: var(--dim);
}

.toggle {
  position: relative;
  width: 74px;
  height: 30px;
  border-radius: 15px;
  border: 1px solid var(--line-strong);
  background: rgba(0, 240, 255, 0.04);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.18s, box-shadow 0.18s;
}
.toggle-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--dim);
  transition: transform 0.18s ease, background 0.18s;
}
.toggle.on {
  background: rgba(0, 240, 255, 0.14);
  box-shadow: 0 0 14px rgba(0, 240, 255, 0.25);
}
.toggle.on .toggle-knob {
  transform: translateX(44px);
  background: var(--cyan);
  box-shadow: 0 0 10px rgba(0, 240, 255, 0.8);
}
.toggle-state {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 9px;
  letter-spacing: 0.2em;
  color: var(--dim);
  font-family: var(--font-mono);
}
.toggle.on .toggle-state {
  display: none;
}

.modal-close {
  margin-top: 22px;
  width: 100%;
  font-size: 13px;
}
</style>
