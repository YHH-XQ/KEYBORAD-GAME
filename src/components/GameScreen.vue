<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { BestRecord, GameMode, ModeEngine, StudyStyle } from '../types'
import { useWordMode } from '../composables/useWordMode'
import { useShootingMode } from '../composables/useShootingMode'
import { useStudyMode } from '../composables/useStudyMode'
import { submitRun } from '../composables/useScores'
import { useGameLoop } from '../composables/useGameLoop'
import { wordSource } from '../composables/useWordSource'
import { isFavorite, toggleFavorite } from '../composables/useFavorites'
import { meaningOf } from '../data/words'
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

// 背单词词卡 / 选择题的例句与音标展开由组件自己管理，这里只拿一个调用句柄
type RevealHandle = { toggleReveal: () => void }
const studyArenaRef = ref<RevealHandle | null>(null)
const quizArenaRef = ref<RevealHandle | null>(null)

// 分别持有各模式引擎实例，避免在联合类型上访问模式专属字段
const wordEngine = props.mode === 'word' ? useWordMode(wordSource.value) : null
const shootEngine = props.mode === 'shooting' ? useShootingMode(wordSource.value) : null
const studyEngine =
  props.mode === 'study' ? useStudyMode(props.studyStyle ?? 'dictation', wordSource.value, 'study') : null
/** 英译中模式：固定四选一「看英文选中文」，结算独立计入 meaning 纪录 */
const meaningEngine =
  props.mode === 'meaning' ? useStudyMode('quiz', wordSource.value, 'meaning') : null
/** 四选一引擎（背单词·选择 或 英译中），供 QuizArena 与快捷键共用 */
const quizEngine =
  studyEngine && studyEngine.styleName === 'quiz' ? studyEngine : meaningEngine
const engine: ModeEngine = (wordEngine ?? shootEngine ?? studyEngine ?? meaningEngine)!
const loop = useGameLoop((dt) => engine.tick(dt))

/** 英译中答错后等待用户看完例句确认（此时读秒冻结） */
const quizReviewPending = computed(() => !!quizEngine?.quiz.value?.reviewPending)

/** 当前可收藏的单词（单词/背单词/英译中取当前词，射击取锁定目标） */
const activeWord = computed(() => {
  if (wordEngine) return wordEngine.currentWord.value
  if (studyEngine) return studyEngine.currentWord.value
  if (meaningEngine) return meaningEngine.currentWord.value
  if (shootEngine) return shootEngine.lockedWord.value
  return ''
})
const activeMeaning = computed(() => (activeWord.value ? meaningOf(activeWord.value) : ''))
const activeFavorited = computed(() => (activeWord.value ? isFavorite(activeWord.value) : false))

function onToggleFavorite() {
  if (!activeWord.value) return
  toggleFavorite(activeWord.value, activeMeaning.value)
}

let finishTimer = 0

function onKeydown(e: KeyboardEvent) {
  if (e.repeat) return
  if (e.ctrlKey || e.metaKey || e.altKey) return

  // 背单词 / 英译中模式快捷键：回车收藏 / 取消收藏，空格看例句（无例句时看音标）
  if ((studyEngine || meaningEngine) && engine.status.value === 'playing') {
    if (e.key === 'Enter') {
      e.preventDefault()
      // 英译中答错复盘时，回车用于确认看完了例句并进入下一题
      if (quizReviewPending.value) quizEngine?.confirmReview()
      else onToggleFavorite()
      return
    }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault()
      // 复盘时例句保持展开，不允许收起
      if (quizReviewPending.value) return
      studyArenaRef.value?.toggleReveal()
      quizArenaRef.value?.toggleReveal()
      return
    }
  }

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

/** 触屏没有 ESC，提供按钮暂停（复用同一暂停层） */
function pauseGame() {
  if (engine.status.value === 'playing') engine.status.value = 'paused'
}

/** 是否为四选一玩法（无需字母键盘，避免白占手机纵向空间） */
const isQuizMode = computed(() => studyEngine?.styleName === 'quiz' || !!meaningEngine)

/** 过关后点击继续：复用 ENTER 键的引擎流程进入下一关（手机没有物理 Enter） */
function continueGame() {
  engine.handleKey(new KeyboardEvent('keydown', { key: 'Enter' }))
}

// 中途退出也保留本局成绩（不弹结算页，静默提交）
function exitGame() {
  if (engine.status.value !== 'gameOver') submitRun(props.mode, engine.getRunRecord())
  emit('exit')
}
</script>

<template>
  <div class="game" :class="{ 'is-quiz': isQuizMode }">
    <GameHud
      :hud="engine.hud"
      :timer-paused="quizReviewPending && engine.status.value === 'playing'"
    />

    <div class="stage">
      <WordArena
        v-if="wordEngine"
        :current-word="wordEngine.currentWord.value"
        :typed-len="wordEngine.typedLen.value"
        :meaning="wordEngine.currentMeaning.value"
        :error-flash="wordEngine.errorFlash.value"
        :favorited="activeFavorited"
        @toggle-favorite="onToggleFavorite"
      />
      <ShootingArena
        v-else-if="shootEngine"
        :engine="shootEngine"
        :locked-meaning="shootEngine.lockedMeaning.value"
        :locked-word="shootEngine.lockedWord.value"
        :favorited="activeFavorited"
        @toggle-favorite="onToggleFavorite"
      />
      <StudyArena
        ref="studyArenaRef"
        v-else-if="studyEngine && studyEngine.styleName !== 'quiz'"
        :study-style="studyEngine.styleName"
        :word="studyEngine.currentWord.value"
        :meaning="studyEngine.currentMeaning.value"
        :typed-len="studyEngine.typedLen.value"
        :reveal="studyEngine.reveal.value"
        :error-flash="studyEngine.errorFlash.value"
        :favorited="activeFavorited"
        @toggle-favorite="onToggleFavorite"
      />
      <QuizArena
        ref="quizArenaRef"
        v-else-if="quizEngine"
        :word="quizEngine.currentWord.value"
        :options="quizEngine.quiz.value?.options ?? []"
        :correct="quizEngine.quiz.value?.correct ?? 0"
        :picked="quizEngine.quiz.value?.picked ?? -1"
        :error-flash="quizEngine.errorFlash.value"
        :favorited="activeFavorited"
        :review-pending="quizEngine.quiz.value?.reviewPending ?? false"
        :require-confirm="!!meaningEngine"
        @pick="quizEngine.pickOption"
        @confirm="quizEngine.confirmReview"
        @toggle-favorite="onToggleFavorite"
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
        :missed="studyEngine?.missedWords.value ?? meaningEngine?.missedWords.value"
        @next="continueGame"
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

      <!-- 触屏控制：暂停 / 退出（放在舞台内，避开 HUD 右侧的连击与生命） -->
      <div class="stage-actions">
        <button
          class="stage-btn btn-pause"
          type="button"
          title="暂停"
          aria-label="暂停"
          :disabled="engine.status.value !== 'playing'"
          @click="pauseGame"
        >
          ⏸
        </button>
        <button
          class="stage-btn btn-exit"
          type="button"
          title="退出"
          aria-label="退出"
          @click="exitGame"
        >
          ✕
        </button>
      </div>
    </div>

    <div v-if="!isQuizMode" class="vkb-slot">
      <VirtualKeyboard
        :next-key="engine.nextKey.value"
        :error-flash="engine.errorFlash.value"
        :wrong-key="engine.wrongKey.value"
      />
    </div>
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
  padding: 16px;
  overflow-y: auto;
  background: rgba(4, 6, 13, 0.85);
  backdrop-filter: blur(3px);
}
.pause-title {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: clamp(28px, 6vw, 44px);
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
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
}
.pause-hint {
  margin-top: 14px;
  font-size: 11px;
  color: var(--dim);
  opacity: 0.7;
}

/* 舞台内控制按钮（触屏可达，且不压住 HUD 右块） */
.stage-actions {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 60;
  display: flex;
  gap: 6px;
}
.stage-btn {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  background: rgba(10, 20, 40, 0.78);
  border: 1px solid var(--line);
  color: var(--dim);
  font-size: 15px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, opacity 0.15s;
}
.stage-btn:hover:not(:disabled) {
  color: var(--cyan);
  border-color: var(--line-strong);
}
.btn-exit:hover {
  color: var(--err);
  border-color: rgba(255, 56, 96, 0.5);
}
.stage-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.vkb-slot {
  flex: none;
  min-width: 0;
  width: 100%;
}

/* 触屏不需要「按 ESC」提示 */
@media (pointer: coarse) {
  .pause-hint {
    display: none;
  }
}

@media (max-width: 600px) {
  .game {
    padding: max(8px, env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) 0
      calc(8px + env(safe-area-inset-left));
    gap: 8px;
  }
  .stage {
    border-radius: 8px;
  }
  .stage-btn {
    width: 44px;
    height: 44px;
  }
}

@media (max-height: 560px) {
  .game {
    gap: 6px;
    padding: max(6px, env(safe-area-inset-top)) calc(6px + env(safe-area-inset-right))
      max(6px, env(safe-area-inset-bottom)) calc(6px + env(safe-area-inset-left));
  }
  .pause {
    gap: 8px;
  }
  .pause-actions {
    margin-top: 8px;
    gap: 10px;
  }
}

/* 横屏矮屏：舞台与键盘左右分栏，避免键盘把竞技场压到约 110px */
@media (orientation: landscape) and (max-height: 560px) {
  .game {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    grid-template-rows: auto minmax(0, 1fr);
  }
  .game.is-quiz {
    grid-template-columns: minmax(0, 1fr);
  }
  .hud {
    grid-column: 1 / -1;
  }
  .stage {
    grid-column: 1;
    grid-row: 2;
  }
  .game.is-quiz .stage {
    grid-column: 1 / -1;
  }
  .vkb-slot {
    grid-column: 2;
    grid-row: 2;
    width: auto;
    display: flex;
    align-items: center;
    overflow: hidden;
  }
}
</style>
