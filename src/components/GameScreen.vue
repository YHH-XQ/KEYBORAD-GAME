<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import type { BestRecord, GameMode, ModeEngine, StudyStyle } from '../types'
import { useWordMode } from '../composables/useWordMode'
import { useShootingMode } from '../composables/useShootingMode'
import { useStudyMode } from '../composables/useStudyMode'
import { submitRun } from '../composables/useScores'
import { useGameLoop } from '../composables/useGameLoop'
import GameHud from './GameHud.vue'
import WordArena from './WordArena.vue'
import ShootingArena from './ShootingArena.vue'
import StudyArena from './StudyArena.vue'
import QuizArena from './QuizArena.vue'
import VirtualKeyboard from './VirtualKeyboard.vue'
import CountdownOverlay from './CountdownOverlay.vue'
import LevelResultOverlay from './LevelResultOverlay.vue'

const props = defineProps<{ mode: GameMode; startLevel?: number; studyStyle?: StudyStyle }>()
const emit = defineEmits<{ finish: [rec: BestRecord]; exit: [] }>()

// 分别持有各模式引擎实例，避免在联合类型上访问模式专属字段
const wordEngine = props.mode === 'word' ? useWordMode() : null
const shootEngine = props.mode === 'shooting' ? useShootingMode() : null
const studyEngine = props.mode === 'study' ? useStudyMode(props.studyStyle ?? 'dictation') : null
const engine: ModeEngine = (wordEngine ?? shootEngine ?? studyEngine)!
const loop = useGameLoop((dt) => engine.tick(dt))

let finishTimer = 0

function onKeydown(e: KeyboardEvent) {
  if (e.repeat) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  engine.handleKey(e)
}

function onVisibility() {
  if (document.hidden && engine.status.value === 'playing') {
    engine.status.value = 'paused'
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('visibilitychange', onVisibility)
  engine.start(props.startLevel ?? 1)
  loop.start()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('visibilitychange', onVisibility)
  clearTimeout(finishTimer)
  loop.stop()
  engine.destroy()
})

// 结束 → 交给 App 展示结果（稍作延迟，让失败瞬间可见）
watch(engine.status, (s) => {
  if (s === 'gameOver') {
    finishTimer = window.setTimeout(() => emit('finish', engine.getRunRecord()), 900)
  }
})

function resume() {
  if (engine.status.value === 'paused') engine.status.value = 'playing'
}

// 中途退出也保留本局成绩（不弹结算页，静默提交）
function exitGame() {
  if (engine.status.value !== 'gameOver') submitRun(props.mode, engine.getRunRecord())
  emit('exit')
}
</script>

<template>
  <div class="game">
    <GameHud :hud="engine.hud" />

    <div class="stage">
      <WordArena
        v-if="wordEngine"
        :current-word="wordEngine.currentWord.value"
        :typed-len="wordEngine.typedLen.value"
        :meaning="wordEngine.currentMeaning.value"
        :preview="wordEngine.preview.value"
        :error-flash="wordEngine.errorFlash.value"
      />
      <ShootingArena
        v-else-if="shootEngine"
        :engine="shootEngine"
        :locked-meaning="shootEngine.lockedMeaning.value"
      />
      <StudyArena
        v-else-if="studyEngine && studyEngine.styleName !== 'quiz'"
        :study-style="studyEngine.styleName"
        :word="studyEngine.currentWord.value"
        :meaning="studyEngine.currentMeaning.value"
        :typed-len="studyEngine.typedLen.value"
        :reveal="studyEngine.reveal.value"
        :preview="studyEngine.preview.value"
        :error-flash="studyEngine.errorFlash.value"
      />
      <QuizArena
        v-else-if="studyEngine"
        :word="studyEngine.currentWord.value"
        :options="studyEngine.quiz.value?.options ?? []"
        :correct="studyEngine.quiz.value?.correct ?? 0"
        :picked="studyEngine.quiz.value?.picked ?? -1"
        :error-flash="studyEngine.errorFlash.value"
        @pick="studyEngine.pickOption"
      />

      <CountdownOverlay
        v-if="engine.status.value === 'countdown'"
        :countdown-left="engine.countdownLeft.value"
        :level="engine.hud.level"
        :quota="engine.hud.quotaTotal"
        :time-limit="engine.hud.timeLimit"
      />

      <LevelResultOverlay
        v-if="engine.status.value === 'levelClear'"
        :level="engine.lastClear.level"
        :base="engine.lastClear.base"
        :time-bonus="engine.lastClear.timeBonus"
        :total="engine.hud.score"
        :missed="studyEngine?.missedWords.value"
      />

      <!-- 暂停 -->
      <div v-if="engine.status.value === 'paused'" class="pause overlay">
        <div class="pause-title">PAUSED</div>
        <div class="pause-sub">游戏已暂停</div>
        <div class="pause-actions">
          <button class="btn-neon" @click="resume">继 续</button>
          <button class="btn-neon btn-neon--magenta" @click="exitGame">退出主页</button>
        </div>
        <div class="pause-hint">按 ESC 也可继续</div>
      </div>
    </div>

    <VirtualKeyboard
      :next-key="engine.nextKey.value"
      :error-flash="engine.errorFlash.value"
      :wrong-key="engine.wrongKey.value"
    />

    <button class="btn-exit" title="退出" @click="exitGame">✕</button>
  </div>
</template>

<style scoped>
.game {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 14px 18px 0;
  gap: 12px;
  position: relative;
}

.stage {
  flex: 1;
  position: relative;
  min-height: 0;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(4, 8, 18, 0.5);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.overlay {
  position: absolute;
  inset: 0;
  z-index: 50;
}

/* 暂停 */
.pause {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: rgba(4, 6, 13, 0.85);
  backdrop-filter: blur(3px);
}
.pause-title {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: 44px;
  letter-spacing: 0.3em;
  color: var(--cyan);
  text-shadow: 0 0 20px rgba(0, 240, 255, 0.6);
}
.pause-sub {
  font-size: 13px;
  color: var(--dim);
  letter-spacing: 0.3em;
}
.pause-actions {
  margin-top: 18px;
  display: flex;
  gap: 16px;
}
.pause-hint {
  margin-top: 14px;
  font-size: 11px;
  color: var(--dim);
  opacity: 0.7;
}

.btn-exit {
  position: absolute;
  top: 20px;
  right: 24px;
  z-index: 60;
  width: 30px;
  height: 30px;
  border-radius: 6px;
  background: rgba(10, 20, 40, 0.6);
  border: 1px solid var(--line);
  color: var(--dim);
  font-size: 13px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.btn-exit:hover {
  color: var(--err);
  border-color: rgba(255, 56, 96, 0.5);
}
</style>
