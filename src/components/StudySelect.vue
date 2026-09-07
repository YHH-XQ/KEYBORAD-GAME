<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { StudyStyle } from '../types'

const emit = defineEmits<{ start: [style: StudyStyle, free: boolean]; back: [] }>()

const STYLES: { id: StudyStyle; title: string; glyph: string; desc: string }[] = [
  { id: 'dictation', title: '默 写', glyph: '文→_', desc: '只见中文释义，凭记忆拼写单词。首字母有提示，连错 2 次自动多亮一个字母。' },
  { id: 'copy', title: '抄 写', glyph: '文⇄A', desc: '单词 + 释义同时显示，照着输入一遍，轻松加深印象。' },
  { id: 'quiz', title: '选 择', glyph: 'A·四选一', desc: '看单词，从 4 个中文释义中选出正确的（按 1-4 键）。' },
]

const styleIndex = ref(0)
const free = ref(false)

const currentStyle = computed(() => STYLES[styleIndex.value])

function moveStyle(delta: number) {
  styleIndex.value = (styleIndex.value + delta + STYLES.length) % STYLES.length
}

function onKey(e: KeyboardEvent) {
  if (e.repeat) return
  switch (e.key) {
    case 'ArrowLeft':
      e.preventDefault()
      moveStyle(-1)
      break
    case 'ArrowRight':
      e.preventDefault()
      moveStyle(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      free.value = false
      break
    case 'ArrowDown':
      e.preventDefault()
      free.value = true
      break
    case 'Enter':
      e.preventDefault()
      emit('start', currentStyle.value.id, free.value)
      break
    case 'Escape':
      e.preventDefault()
      emit('back')
      break
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="study-select">
    <header class="ss-head">
      <div class="ss-tag">STUDY MODE</div>
      <h1 class="ss-title">背 单 词</h1>
      <p class="ss-sub">CET6 词库 · 左右选玩法，上下选流程，ENTER 进入</p>
    </header>

    <div class="ss-styles">
      <button
        v-for="(s, i) in STYLES"
        :key="s.id"
        class="ss-card"
        :class="{ selected: styleIndex === i }"
        @mouseenter="styleIndex = i"
        @focus="styleIndex = i"
        @click="emit('start', s.id, free)"
      >
        <div class="ss-glyph">{{ s.glyph }}</div>
        <h2 class="ss-card-title">{{ s.title }}</h2>
        <p class="ss-desc">{{ s.desc }}</p>
        <div class="ss-hint">按 ENTER 开始</div>
      </button>
    </div>

    <div class="ss-flow" role="radiogroup" aria-label="选择流程">
      <button
        class="ss-flow-btn"
        :class="{ on: !free }"
        @click="free = false"
      >
        闯关模式<span class="ss-flow-sub">选关 · 限时 · 计分纪录</span>
      </button>
      <button
        class="ss-flow-btn"
        :class="{ on: free }"
        @click="free = true"
      >
        自由练习<span class="ss-flow-sub">无时限 · 循环出词 · 无纪录</span>
      </button>
    </div>

    <footer class="ss-foot">
      <span class="foot-key">←/→</span> 玩法 ·
      <span class="foot-key">↑/↓</span> 流程 ·
      <span class="foot-key">ENTER</span> 进入 ·
      <span class="foot-key">ESC</span> 返回主页
    </footer>
  </div>
</template>

<style scoped>
.study-select {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 30px;
  padding: 24px;
  overflow-y: auto;
}

.ss-head {
  text-align: center;
}
.ss-tag {
  font-size: 11px;
  letter-spacing: 0.5em;
  color: var(--dim);
  animation: blink-caret 1.6s steps(1) infinite;
}
.ss-title {
  margin-top: 12px;
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(28px, 4.5vw, 42px);
  letter-spacing: 0.12em;
  color: var(--amber);
  text-shadow: 0 0 16px rgba(255, 184, 0, 0.55);
}
.ss-sub {
  margin-top: 10px;
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.15em;
}

.ss-styles {
  display: flex;
  gap: 22px;
  flex-wrap: wrap;
  justify-content: center;
}

.ss-card {
  width: 250px;
  padding: 24px 20px 16px;
  text-align: center;
  cursor: pointer;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  backdrop-filter: blur(8px);
  color: var(--text);
  font-family: var(--font-mono);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.ss-card:hover {
  transform: translateY(-4px);
  outline: none;
}
.ss-card.selected {
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 28px rgba(255, 184, 0, 0.2), inset 0 0 26px rgba(255, 184, 0, 0.05);
  transform: translateY(-4px);
}
.ss-card:focus-visible {
  outline: none;
}

.ss-glyph {
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  letter-spacing: 0.1em;
  color: var(--amber);
  text-shadow: 0 0 14px rgba(255, 184, 0, 0.5);
  margin-bottom: 10px;
}

.ss-card-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 20px;
  letter-spacing: 0.2em;
  color: var(--amber);
  margin-bottom: 10px;
}

.ss-desc {
  font-size: 12px;
  line-height: 1.8;
  color: var(--dim);
  min-height: 66px;
}

.ss-hint {
  margin-top: 8px;
  font-size: 10px;
  letter-spacing: 0.3em;
  color: var(--dim);
  opacity: 0;
  transition: opacity 0.18s;
}
.ss-card:hover .ss-hint,
.ss-card.selected .ss-hint {
  opacity: 1;
}

.ss-flow {
  display: flex;
  gap: 14px;
}
.ss-flow-btn {
  min-width: 190px;
  padding: 12px 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: rgba(10, 20, 40, 0.5);
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 15px;
  letter-spacing: 0.2em;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.ss-flow-btn.on {
  color: var(--text);
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 18px rgba(255, 184, 0, 0.18);
}
.ss-flow-sub {
  font-size: 10px;
  letter-spacing: 0.12em;
  opacity: 0.65;
}

.ss-foot {
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.12em;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
.foot-key {
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1px 7px;
  color: var(--amber);
  font-size: 11px;
}
</style>
