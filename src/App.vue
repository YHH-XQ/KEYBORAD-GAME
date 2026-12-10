<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import type { BestRecord, GameMode, StudyStyle } from './types'
import { submitRun } from './composables/useScores'
import { ensureAudio } from './composables/useAudio'
import { bootArcade, currentUser } from './composables/useAuth'
import BootScreen from './components/BootScreen.vue'
import UserGate from './components/UserGate.vue'
import HomeScreen from './components/HomeScreen.vue'
import StudySelect from './components/StudySelect.vue'
import LevelSelect from './components/LevelSelect.vue'
import GameScreen from './components/GameScreen.vue'
import FreeStudyScreen from './components/FreeStudyScreen.vue'
import ResultScreen from './components/ResultScreen.vue'

type Screen = 'boot' | 'login' | 'home' | 'studySelect' | 'levelSelect' | 'game' | 'freeStudy' | 'result'

const screen = ref<Screen>('boot')
const mode = ref<GameMode>('word')
const studyStyle = ref<StudyStyle>('dictation')
const startLevel = ref(1)
const lastRecord = ref<BestRecord | null>(null)
const isNewRecord = ref(false)

async function boot() {
  // 探测存储服务、恢复记住的用户（服务不可达则降级单机模式）
  await bootArcade()
  screen.value = currentUser.value ? 'home' : 'login'
}

function openLevelSelect(m: GameMode) {
  // 背单词先进玩法/流程选择屏
  if (m === 'study') {
    screen.value = 'studySelect'
    return
  }
  mode.value = m
  screen.value = 'levelSelect'
}

function onStudyStart(style: StudyStyle, free: boolean) {
  studyStyle.value = style
  if (free) {
    screen.value = 'freeStudy'
    return
  }
  mode.value = 'study'
  screen.value = 'levelSelect'
}

function startGame(level: number) {
  startLevel.value = level
  screen.value = 'game'
}

function onFinish(rec: BestRecord) {
  lastRecord.value = rec
  isNewRecord.value = submitRun(mode.value, rec)
  screen.value = 'result'
}

function replay() {
  screen.value = 'game'
}

function goHome() {
  screen.value = 'home'
}

function switchUser() {
  screen.value = 'login'
}

// 首次用户手势时初始化 AudioContext（浏览器自动播放策略）
function unlockAudio() {
  ensureAudio()
  window.removeEventListener('pointerdown', unlockAudio)
  window.removeEventListener('keydown', unlockAudio)
}
onMounted(() => {
  window.addEventListener('pointerdown', unlockAudio)
  window.addEventListener('keydown', unlockAudio)
  void boot()
})
onUnmounted(() => {
  window.removeEventListener('pointerdown', unlockAudio)
  window.removeEventListener('keydown', unlockAudio)
})
</script>

<template>
  <div class="app">
    <Transition name="screen" mode="out-in">
      <BootScreen v-if="screen === 'boot'" key="boot" />
      <UserGate v-else-if="screen === 'login'" key="login" @ready="goHome" />
      <HomeScreen
        v-else-if="screen === 'home'"
        key="home"
        @select="openLevelSelect"
        @switch-user="switchUser"
      />
      <StudySelect
        v-else-if="screen === 'studySelect'"
        key="studySelect"
        @start="onStudyStart"
        @back="goHome"
      />
      <LevelSelect
        v-else-if="screen === 'levelSelect'"
        :key="'select-' + mode"
        :mode="mode"
        @start="startGame"
        @back="goHome"
      />
      <FreeStudyScreen
        v-else-if="screen === 'freeStudy'"
        :key="'free-' + studyStyle"
        :study-style="studyStyle"
        @exit="goHome"
      />
      <GameScreen
        v-else-if="screen === 'game'"
        :key="'game-' + mode + '-' + studyStyle + '-' + startLevel"
        :mode="mode"
        :start-level="startLevel"
        :study-style="studyStyle"
        @finish="onFinish"
        @exit="goHome"
      />
      <ResultScreen
        v-else
        key="result"
        :mode="mode"
        :record="lastRecord!"
        :is-best="isNewRecord"
        @replay="replay"
        @home="goHome"
      />
    </Transition>

    <!-- CRT 覆层 -->
    <div class="crt-scanlines" aria-hidden="true"></div>
    <div class="crt-vignette" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.app {
  height: 100%;
}

.screen-enter-active,
.screen-leave-active {
  transition: opacity 0.28s ease, transform 0.28s ease;
}
.screen-enter-from {
  opacity: 0;
  transform: scale(0.98);
}
.screen-leave-to {
  opacity: 0;
  transform: scale(1.02);
}
</style>
