<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { GameMode } from '../types'
import { getBest } from '../composables/useScores'
import { currentUser, offline } from '../composables/useAuth'
import SettingsModal from './SettingsModal.vue'

const emit = defineEmits<{ select: [mode: GameMode]; switchUser: [] }>()

const showSettings = ref(false)

// 卡片顺序与键盘选中：←/→ 在三张卡间循环，Enter 进入选中模式；鼠标 hover 同步
const ORDER: GameMode[] = ['word', 'study', 'shooting']
const selectedIndex = ref(0)
const selected = computed(() => ORDER[selectedIndex.value])

const bests = computed(() => ({
  word: getBest('word'),
  study: getBest('study'),
  shooting: getBest('shooting'),
}))

function onKeydown(e: KeyboardEvent) {
  if (showSettings.value) return
  if (e.key === 'ArrowLeft') {
    selectedIndex.value = (selectedIndex.value + ORDER.length - 1) % ORDER.length
    e.preventDefault()
  } else if (e.key === 'ArrowRight') {
    selectedIndex.value = (selectedIndex.value + 1) % ORDER.length
    e.preventDefault()
  } else if (e.key === 'Enter') {
    // 阻止聚焦卡片上的原生 click 激活，避免 select 触发两次
    e.preventDefault()
    emit('select', selected.value)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="home">
    <!-- 顶部标题 -->
    <header class="hero">
      <div class="hero-tag">INSERT COIN · READY</div>
      <h1 class="title">
        <span class="t-neon">NEON</span>
        <span class="t-sep">·</span>
        <span class="t-type">TYPING</span>
        <span class="t-sep">·</span>
        <span class="t-arcade">ARCADE</span>
      </h1>
      <p class="subtitle">霓虹打字街机 — 键盘就是你的武器</p>
    </header>

    <!-- 模式卡片 -->
    <main class="modes">
      <button
        class="mode-card mode-word"
        :class="{ selected: selected === 'word' }"
        @mouseenter="selectedIndex = 0"
        @focus="selectedIndex = 0"
        @click="emit('select', 'word')"
      >
        <div class="card-glyph glyph-word">
          <span class="glyph-letter g-done">k</span><span class="glyph-letter g-done">e</span
          ><span class="glyph-letter g-next">y</span><span class="glyph-letter">&nbsp;</span>
        </div>
        <h2 class="card-title">单词闯关</h2>
        <p class="card-desc">
          在时限内逐字母输入单词，<br />完成目标词数即过关。
        </p>
        <div class="card-best">
          <template v-if="bests.word.score > 0">
            <span class="best-label">最高纪录</span>
            <span class="best-val hud-num">{{ bests.word.score.toLocaleString() }}</span>
            <span class="best-sub">LV.{{ bests.word.level }} · {{ bests.word.wpm }} WPM</span>
          </template>
          <template v-else>
            <span class="best-empty">尚无纪录 — 虚位以待</span>
          </template>
        </div>
        <div class="card-hint">按 ENTER 选关</div>
      </button>

      <button
        class="mode-card mode-study"
        :class="{ selected: selected === 'study' }"
        @mouseenter="selectedIndex = 1"
        @focus="selectedIndex = 1"
        @click="emit('select', 'study')"
      >
        <div class="card-glyph glyph-study">
          <span class="gs-en">word</span>
          <span class="gs-arrow">→</span>
          <span class="gs-cn">中文</span>
        </div>
        <h2 class="card-title">背 单 词</h2>
        <p class="card-desc">
          默写 / 抄写 / 四选一三种玩法，<br />闯关计分或自由练习。
        </p>
        <div class="card-best">
          <template v-if="bests.study.score > 0">
            <span class="best-label">最高纪录</span>
            <span class="best-val hud-num">{{ bests.study.score.toLocaleString() }}</span>
            <span class="best-sub">LV.{{ bests.study.level }} · {{ bests.study.wpm }} WPM</span>
          </template>
          <template v-else>
            <span class="best-empty">尚无纪录 — 虚位以待</span>
          </template>
        </div>
        <div class="card-hint">按 ENTER 选玩法</div>
      </button>

      <button
        class="mode-card mode-shooting"
        :class="{ selected: selected === 'shooting' }"
        @mouseenter="selectedIndex = 2"
        @focus="selectedIndex = 2"
        @click="emit('select', 'shooting')"
      >
        <div class="card-glyph glyph-ship">
          <div class="mini-ship"></div>
          <div class="mini-laser"></div>
          <div class="mini-enemy">A</div>
        </div>
        <h2 class="card-title">射击闯关</h2>
        <p class="card-desc">
          敌舰携带单词逼近，<br />输入完整单词发射激光将其击毁。
        </p>
        <div class="card-best">
          <template v-if="bests.shooting.score > 0">
            <span class="best-label">最高纪录</span>
            <span class="best-val hud-num">{{ bests.shooting.score.toLocaleString() }}</span>
            <span class="best-sub">LV.{{ bests.shooting.level }} · {{ bests.shooting.wpm }} WPM</span>
          </template>
          <template v-else>
            <span class="best-empty">尚无纪录 — 虚位以待</span>
          </template>
        </div>
        <div class="card-hint">按 ENTER 选关</div>
      </button>
    </main>

    <!-- 底部说明 -->
    <footer class="foot">
      <span class="foot-key">←/→</span> 选择 ·
      <span class="foot-key">ENTER</span> 选关 ·
      <span class="foot-key">ESC</span> 暂停 ·
      <span class="foot-key">A-Z</span> 输入 · 连击越高倍率越高 ×1 → ×4
      <button
        v-if="offline"
        class="btn-user btn-user--off"
        title="存储服务未连接，纪录仅保存在本浏览器"
      >
        ◉ 本地模式
      </button>
      <button
        v-else-if="currentUser"
        class="btn-user"
        title="切换玩家档案"
        @click="emit('switchUser')"
      >
        ◈ {{ currentUser.name }}
      </button>
      <button class="btn-settings" title="设置" @click="showSettings = true">⚙ 设置</button>
    </footer>

    <SettingsModal v-if="showSettings" @close="showSettings = false" />
  </div>
</template>

<style scoped>
.home {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 42px;
  padding: 24px;
  overflow-y: auto;
}

/* ---------- hero ---------- */

.hero {
  text-align: center;
}

.hero-tag {
  font-size: 11px;
  letter-spacing: 0.5em;
  color: var(--dim);
  animation: blink-caret 1.6s steps(1) infinite;
  margin-bottom: 14px;
}

.title {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(34px, 6vw, 64px);
  letter-spacing: 0.06em;
  line-height: 1;
}
.t-neon {
  color: var(--cyan);
  text-shadow: 0 0 12px rgba(0, 240, 255, 0.8), 0 0 42px rgba(0, 240, 255, 0.35);
}
.t-type {
  color: var(--text);
  text-shadow: 0 0 12px rgba(200, 230, 255, 0.35);
}
.t-arcade {
  color: var(--magenta);
  text-shadow: 0 0 12px rgba(255, 45, 120, 0.8), 0 0 42px rgba(255, 45, 120, 0.35);
}
.t-sep {
  color: var(--dim);
  margin: 0 0.15em;
}

.subtitle {
  margin-top: 14px;
  color: var(--dim);
  letter-spacing: 0.3em;
  font-size: 13px;
}

/* ---------- mode cards ---------- */

.modes {
  display: flex;
  gap: 28px;
  flex-wrap: wrap;
  justify-content: center;
}

.mode-card {
  width: 320px;
  padding: 30px 26px 22px;
  text-align: center;
  cursor: pointer;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  backdrop-filter: blur(8px);
  color: var(--text);
  font-family: var(--font-mono);
  position: relative;
  overflow: hidden;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.mode-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--glow-grad, transparent);
  opacity: 0;
  transition: opacity 0.18s ease;
  pointer-events: none;
}
.mode-card:hover,
.mode-card:focus-visible {
  transform: translateY(-5px);
  outline: none;
}
.mode-word:hover,
.mode-word:focus-visible,
.mode-word.selected {
  border-color: var(--line-strong);
  box-shadow: 0 0 30px rgba(0, 240, 255, 0.18), inset 0 0 30px rgba(0, 240, 255, 0.05);
}
.mode-shooting:hover,
.mode-shooting:focus-visible,
.mode-shooting.selected {
  border-color: rgba(255, 45, 120, 0.5);
  box-shadow: 0 0 30px rgba(255, 45, 120, 0.18), inset 0 0 30px rgba(255, 45, 120, 0.05);
}
.mode-study:hover,
.mode-study:focus-visible,
.mode-study.selected {
  border-color: rgba(255, 184, 0, 0.55);
  box-shadow: 0 0 30px rgba(255, 184, 0, 0.18), inset 0 0 30px rgba(255, 184, 0, 0.05);
}

.card-glyph {
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

/* word glyph: typed letters */
.glyph-word {
  font-size: 34px;
  gap: 2px;
}
.glyph-letter {
  color: var(--dim);
}
.g-done {
  color: var(--ok);
  text-shadow: 0 0 10px rgba(61, 255, 139, 0.7);
}
.g-next {
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.8);
  animation: blink-caret 1s steps(1) infinite;
}

/* ship glyph */
.glyph-ship {
  position: relative;
  width: 160px;
}
.mini-ship {
  position: absolute;
  left: 8px;
  bottom: 6px;
  width: 26px;
  height: 26px;
  background: var(--cyan);
  clip-path: polygon(50% 0%, 100% 100%, 50% 78%, 0% 100%);
  filter: drop-shadow(0 0 6px rgba(0, 240, 255, 0.8));
}
.mini-laser {
  position: absolute;
  left: 40px;
  bottom: 24px;
  width: 70px;
  height: 2px;
  background: linear-gradient(90deg, var(--cyan), var(--magenta));
  box-shadow: 0 0 8px var(--cyan);
}
.mini-enemy {
  position: absolute;
  right: 18px;
  top: 0;
  width: 30px;
  height: 30px;
  background: var(--magenta);
  clip-path: polygon(50% 100%, 0% 0%, 100% 0%);
  filter: drop-shadow(0 0 6px rgba(255, 45, 120, 0.8));
  color: #fff;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 8px;
}

.card-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 22px;
  letter-spacing: 0.18em;
  margin-bottom: 10px;
}
.mode-word .card-title {
  color: var(--cyan);
}
.mode-shooting .card-title {
  color: var(--magenta);
}
.mode-study .card-title {
  color: var(--amber);
}

/* study glyph: word → 中文 */
.glyph-study {
  align-items: baseline;
  gap: 10px;
}
.gs-en {
  font-size: 24px;
  color: var(--cyan);
  text-shadow: 0 0 10px rgba(0, 240, 255, 0.7);
}
.gs-arrow {
  color: var(--dim);
  animation: blink-caret 1.2s steps(1) infinite;
}
.gs-cn {
  font-size: 26px;
  color: var(--amber);
  text-shadow: 0 0 12px rgba(255, 184, 0, 0.6);
}

.card-desc {
  font-size: 13px;
  line-height: 1.8;
  color: var(--dim);
  margin-bottom: 18px;
}

.card-best {
  min-height: 58px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 10px 0;
  border-top: 1px dashed var(--line);
}
.best-label {
  font-size: 10px;
  letter-spacing: 0.35em;
  color: var(--dim);
}
.best-val {
  font-size: 22px;
  color: var(--amber);
  text-shadow: 0 0 10px rgba(255, 184, 0, 0.5);
}
.best-sub {
  font-size: 11px;
  color: var(--dim);
}
.best-empty {
  font-size: 12px;
  color: var(--dim);
  opacity: 0.6;
  padding-top: 14px;
}

.card-hint {
  margin-top: 12px;
  font-size: 10px;
  letter-spacing: 0.3em;
  color: var(--dim);
  opacity: 0;
  transition: opacity 0.18s;
}
.mode-card:hover .card-hint,
.mode-card.selected .card-hint {
  opacity: 1;
}

/* ---------- footer ---------- */

.foot {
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

.btn-settings {
  margin-left: 14px;
  background: none;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--dim);
  font-family: var(--font-mono);
  font-size: 12px;
  padding: 4px 12px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.btn-settings:hover,
.btn-user:hover {
  color: var(--cyan);
  border-color: var(--line-strong);
}

.btn-user {
  margin-left: 14px;
  background: none;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  padding: 4px 12px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.btn-user--off {
  color: var(--dim);
  cursor: default;
}
</style>
