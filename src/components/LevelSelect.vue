<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { GameMode } from '../types'
import { getLevelConfig } from '../data/levels'
import { getBest } from '../composables/useScores'
import { favorites } from '../composables/useFavorites'
import { dueCount } from '../composables/useMemory'
import { setWordSource, sourceWordPool, wordSource } from '../composables/useWordSource'
import WordSourcePicker from './WordSourcePicker.vue'
import WordbookPicker from './WordbookPicker.vue'

const props = defineProps<{ mode: GameMode }>()
const emit = defineEmits<{ start: [level: number]; back: [] }>()

const TOTAL = 12
const COLS = 6

const MODE_LABEL: Record<GameMode, string> = {
  word: '单词闯关',
  study: '背单词',
  meaning: '英译中',
  shooting: '射击闯关',
}
const MODE_UNIT: Record<GameMode, string> = {
  word: '词',
  study: '词',
  meaning: '题',
  shooting: '舰',
}
const themeClass = computed(() => {
  if (props.mode === 'word') return 'is-word'
  if (props.mode === 'study') return 'is-study'
  if (props.mode === 'meaning') return 'is-meaning'
  return 'is-shooting'
})

const cfgs = Array.from({ length: TOTAL }, (_, i) => getLevelConfig(i + 1))
const bestLevel = computed(() => getBest(props.mode).level)
// 默认停在历史最高到达的关卡（首次玩则第 1 关）
const selected = ref(Math.min(TOTAL, Math.max(1, bestLevel.value || 1)))

/** 当前词源在本关词长范围内的可用情况提示 */
const sourceNote = computed(() => {
  if (wordSource.value === 'all') return ''
  const cfg = cfgs[selected.value - 1]
  const pool = sourceWordPool(wordSource.value, cfg.wordLenMin, cfg.wordLenMax)
  if (!pool) return ''
  if (pool.length === 0) return '当前词长范围无匹配词，本关自动回退全库'
  if (pool.length < cfg.quota) return `词源仅 ${pool.length} 词，少于本关配额会重复出词`
  return `词源可用 ${pool.length} 词`
})

function move(delta: number) {
  selected.value = ((selected.value - 1 + delta + TOTAL) % TOTAL) + 1
}

function onKey(e: KeyboardEvent) {
  if (e.repeat) return
  switch (e.key) {
    case 'ArrowLeft':
      e.preventDefault()
      move(-1)
      break
    case 'ArrowRight':
      e.preventDefault()
      move(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      move(-COLS)
      break
    case 'ArrowDown':
      e.preventDefault()
      move(COLS)
      break
    case 'Enter':
      e.preventDefault()
      emit('start', selected.value)
      break
    case '1':
      setWordSource('all')
      break
    case '2':
      if (favorites.value.length > 0) setWordSource('favorites')
      break
    case '3':
      if (dueCount.value > 0) setWordSource('review')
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
  <div class="level-select" :class="themeClass">
    <button class="ls-back" type="button" @click="emit('back')">← 返回主页</button>

    <header class="ls-head">
      <div class="ls-tag">LEVEL SELECT</div>
      <h1 class="ls-title">{{ MODE_LABEL[mode] }} · 选择起始关卡</h1>
      <p class="ls-sub">从所选关直接开局，得分从零累计 · 历史最高到达 LV.{{ bestLevel || '—' }}</p>
    </header>

    <div class="ls-pickers">
      <WordbookPicker />
      <WordSourcePicker />
    </div>

    <div class="ls-grid" role="listbox" :aria-label="'选择关卡，当前第 ' + selected + ' 关'">
      <button
        v-for="cfg in cfgs"
        :key="cfg.level"
        class="ls-cell"
        :class="{ selected: selected === cfg.level, reached: bestLevel >= cfg.level }"
        role="option"
        :aria-selected="selected === cfg.level"
        @mouseenter="selected = cfg.level"
        @focus="selected = cfg.level"
        @click="emit('start', cfg.level)"
      >
        <span class="ls-num hud-num">{{ cfg.level }}</span>
        <span class="ls-meta">{{ cfg.quota }} {{ MODE_UNIT[mode] }} · {{ cfg.timeLimit }}s</span>
        <span class="ls-meta dim">{{ cfg.wordLenMin }}-{{ cfg.wordLenMax }} 字母</span>
        <span v-if="bestLevel >= cfg.level" class="ls-star" aria-hidden="true">★</span>
      </button>
    </div>

    <div class="panel ls-detail">
      <div class="ls-detail-label">LV.{{ selected }} 难度参数</div>
      <div class="ls-detail-row">
        <span>配额 {{ cfgs[selected - 1].quota }} {{ MODE_UNIT[mode] }}</span>
        <span>时限 {{ cfgs[selected - 1].timeLimit }}s</span>
        <span>词长 {{ cfgs[selected - 1].wordLenMin }}-{{ cfgs[selected - 1].wordLenMax }}</span>
        <template v-if="mode === 'shooting'">
          <span>敌速 {{ cfgs[selected - 1].enemySpeed }}</span>
          <span>同屏 ≤{{ cfgs[selected - 1].maxEnemies }}</span>
        </template>
      </div>
      <div v-if="sourceNote" class="ls-source-note">{{ sourceNote }}</div>
    </div>

    <footer class="ls-foot">
      <span class="foot-key">←→↑↓</span> 选择 ·
      <span class="foot-key">1/2/3</span> 词源 ·
      <span class="foot-key">ENTER</span> 开局 ·
      <span class="foot-key">ESC</span> 返回主页
    </footer>
  </div>
</template>

<style scoped>
.level-select {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  padding: 24px;
  overflow-y: auto;
}

/* 触屏没有 ESC，选关页提供返回入口 */
.ls-back {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left));
  z-index: 3;
  min-height: 40px;
  padding: 6px 14px;
  background: rgba(10, 20, 40, 0.6);
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.ls-back:hover {
  color: var(--cyan);
  border-color: var(--line-strong);
}

/* ---------- head ---------- */

.ls-head {
  text-align: center;
}
.ls-tag {
  font-size: 11px;
  letter-spacing: 0.5em;
  color: var(--dim);
  animation: blink-caret 1.6s steps(1) infinite;
}
.ls-title {
  margin-top: 12px;
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(24px, 4vw, 38px);
  letter-spacing: 0.08em;
}
.is-word .ls-title {
  color: var(--cyan);
  text-shadow: 0 0 14px rgba(0, 240, 255, 0.6);
}
.is-shooting .ls-title {
  color: var(--magenta);
  text-shadow: 0 0 14px rgba(255, 45, 120, 0.6);
}
.is-study .ls-title {
  color: var(--amber);
  text-shadow: 0 0 14px rgba(255, 184, 0, 0.6);
}
.is-meaning .ls-title {
  color: var(--ok);
  text-shadow: 0 0 14px rgba(61, 255, 139, 0.55);
}
.ls-sub {
  margin-top: 10px;
  font-size: 12px;
  color: var(--dim);
  letter-spacing: 0.15em;
}

.ls-pickers {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  max-width: 100%;
}

/* ---------- grid ---------- */

.ls-grid {
  display: grid;
  grid-template-columns: repeat(6, 118px);
  gap: 12px;
}

.ls-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 14px 6px 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--text);
  font-family: var(--font-mono);
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}
.is-word .ls-cell.selected {
  border-color: var(--line-strong);
  box-shadow: 0 0 24px rgba(0, 240, 255, 0.25), inset 0 0 20px rgba(0, 240, 255, 0.06);
  transform: translateY(-4px);
}
.is-shooting .ls-cell.selected {
  border-color: rgba(255, 45, 120, 0.55);
  box-shadow: 0 0 24px rgba(255, 45, 120, 0.25), inset 0 0 20px rgba(255, 45, 120, 0.06);
  transform: translateY(-4px);
}
.is-study .ls-cell.selected {
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 24px rgba(255, 184, 0, 0.25), inset 0 0 20px rgba(255, 184, 0, 0.06);
  transform: translateY(-4px);
}
.is-meaning .ls-cell.selected {
  border-color: rgba(61, 255, 139, 0.55);
  box-shadow: 0 0 24px rgba(61, 255, 139, 0.22), inset 0 0 20px rgba(61, 255, 139, 0.06);
  transform: translateY(-4px);
}
.ls-cell:focus-visible {
  outline: none;
}

.ls-num {
  font-weight: 700;
  font-size: 24px;
  line-height: 1;
  color: var(--dim);
  transition: color 0.15s;
}
.is-word .ls-cell.selected .ls-num {
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.7);
}
.is-shooting .ls-cell.selected .ls-num {
  color: var(--magenta);
  text-shadow: 0 0 10px rgba(255, 45, 120, 0.7);
}
.is-study .ls-cell.selected .ls-num {
  color: var(--amber);
  text-shadow: 0 0 10px rgba(255, 184, 0, 0.7);
}
.is-meaning .ls-cell.selected .ls-num {
  color: var(--ok);
  text-shadow: 0 0 10px rgba(61, 255, 139, 0.7);
}

.ls-meta {
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--text);
  opacity: 0.85;
}
.ls-meta.dim {
  color: var(--dim);
  opacity: 1;
}

.ls-star {
  position: absolute;
  top: 6px;
  right: 8px;
  font-size: 10px;
  color: var(--amber);
  text-shadow: 0 0 8px rgba(255, 184, 0, 0.6);
}

/* ---------- detail ---------- */

.ls-detail {
  width: min(640px, 92vw);
  padding: 14px 20px;
}
.ls-detail-label {
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--dim);
  margin-bottom: 8px;
}
.ls-detail-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  font-size: 13px;
  color: var(--text);
}
.is-word .ls-detail-row,
.is-shooting .ls-detail-row {
  letter-spacing: 0.08em;
}
.ls-source-note {
  margin-top: 8px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--amber);
  opacity: 0.85;
}

/* ---------- foot ---------- */

.ls-foot {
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
  color: var(--cyan);
  font-size: 11px;
}

@media (max-width: 800px) {
  /* 手机上内容可能高于屏幕：改为顶部对齐滚动，避免居中溢出导致页头滚不到 */
  .level-select {
    justify-content: flex-start;
    gap: 16px;
    padding: max(56px, calc(env(safe-area-inset-top) + 44px)) max(12px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
  .ls-back {
    min-height: 44px;
    font-size: 13px;
  }
  .ls-grid {
    grid-template-columns: repeat(3, minmax(96px, 1fr));
    width: min(560px, 92vw);
  }
  .ls-detail {
    width: 92vw;
    padding: 10px 14px;
  }
  /* 手机上用不到物理键盘提示 */
  .ls-foot {
    display: none;
  }
}

@media (max-width: 400px) {
  .ls-grid {
    grid-template-columns: repeat(2, minmax(90px, 1fr));
  }
}

/* 横屏 / 矮屏：同样顶部对齐，压缩间距 */
@media (max-height: 560px) {
  .level-select {
    justify-content: flex-start;
    gap: 12px;
    padding: max(52px, calc(env(safe-area-inset-top) + 40px)) max(12px, env(safe-area-inset-right))
      max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
  .ls-title {
    margin-top: 6px;
    font-size: clamp(20px, 3vw, 30px);
  }
  .ls-sub {
    margin-top: 4px;
  }
  .ls-cell {
    padding: 8px 4px 6px;
  }
  .ls-num {
    font-size: 18px;
  }
  .ls-detail {
    padding: 8px 12px;
  }
  .ls-detail-label {
    margin-bottom: 4px;
  }
}
</style>