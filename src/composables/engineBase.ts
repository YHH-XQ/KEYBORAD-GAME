import { reactive, ref } from 'vue'
import type { BestRecord, GameMode, GameStatus, LevelConfig } from '../types'
import { getLevelConfig } from '../data/levels'
import { computeTimeBonus, multiplierFor } from './useScore'
import { accuracyOf, createTypingStats, wpmOf, type TypingStats } from './useTyping'
import { sfx } from './useAudio'

/**
 * 各模式引擎共享的关卡流程基座：
 * 倒计时 → 进行中（计时/WPM 采样）→ 过关（时间奖励）→ 下一关 / 结束。
 * 模式引擎通过 hooks 注入 onLevelStart / onTickPlaying。
 */
export function createEngineBase(mode: GameMode) {
  const status = ref<GameStatus>('countdown')
  const hud = reactive({
    score: 0,
    combo: 0,
    multiplier: 1,
    wpm: 0,
    accuracy: 1,
    level: 1,
    quotaDone: 0,
    quotaTotal: 0,
    timeLeft: 0,
    timeLimit: 0,
    lives: mode === 'shooting' ? 3 : Infinity,
  })

  const countdownLeft = ref(0)
  const levelConfig = ref<LevelConfig>(getLevelConfig(1))
  const lastClear = reactive({ level: 1, base: 0, timeBonus: 0 })

  const stats: TypingStats = createTypingStats()
  let combo = 0
  let wpmSampleClock = 0
  let ended = false

  function setCombo(v: number) {
    combo = v
    hud.combo = v
    hud.multiplier = multiplierFor(v)
  }

  /** 正确按键：连击 +1 */
  function onCorrectKey() {
    setCombo(combo + 1)
    stats.correctKeys++
    stats.correctChars++
    stats.totalKeys++
    sfx.correct(combo)
  }

  /** 错误按键：连击清零 */
  function onWrongKey() {
    setCombo(0)
    stats.totalKeys++
    sfx.wrong()
  }

  function addScore(points: number) {
    hud.score += points
  }

  function beginLevel(level: number, onLevelStart?: (cfg: LevelConfig) => void) {
    const cfg = getLevelConfig(level)
    levelConfig.value = cfg
    hud.level = level
    hud.quotaDone = 0
    hud.quotaTotal = cfg.quota
    hud.timeLeft = cfg.timeLimit
    hud.timeLimit = cfg.timeLimit
    status.value = 'countdown'
    countdownLeft.value = 3
    ended = false
    onLevelStart?.(cfg)
  }

  /**
   * 共享帧逻辑。返回 true 表示本帧处于 playing 状态（模式引擎应继续自己的 tick）。
   */
  function tickBase(dt: number, onTickPlaying?: (dt: number) => void): boolean {
    if (status.value === 'paused' || status.value === 'levelClear' || status.value === 'gameOver') {
      return false
    }
    if (status.value === 'countdown') {
      const before = Math.ceil(countdownLeft.value)
      countdownLeft.value -= dt
      const after = Math.ceil(countdownLeft.value)
      if (after !== before && after > 0) sfx.tick()
      if (countdownLeft.value <= 0) {
        countdownLeft.value = 0
        status.value = 'playing'
        sfx.go()
      }
      return false
    }
    // playing
    stats.elapsed += dt
    hud.timeLeft = Math.max(0, hud.timeLeft - dt)
    onTickPlaying?.(dt)

    wpmSampleClock += dt
    if (wpmSampleClock >= 0.5) {
      wpmSampleClock = 0
      hud.wpm = wpmOf(stats)
      hud.accuracy = accuracyOf(stats)
    }
    // onTickPlaying 里可能刚好达成配额过关（status 已变为 levelClear），不能被同一帧的时间耗尽覆盖
    if (status.value === 'playing' && hud.timeLeft <= 0 && !ended) gameOverNow()
    return true
  }

  /** 配额达成，立即过关 */
  function levelClearNow() {
    const bonus = computeTimeBonus(hud.timeLeft, hud.level)
    lastClear.level = hud.level
    lastClear.base = hud.score
    lastClear.timeBonus = bonus
    addScore(bonus)
    status.value = 'levelClear'
    sfx.levelClear()
  }

  function gameOverNow() {
    if (ended) return
    ended = true
    status.value = 'gameOver'
    sfx.gameOver()
  }

  function getRunRecord(): BestRecord {
    return {
      score: hud.score,
      level: hud.level,
      wpm: wpmOf(stats),
      accuracy: accuracyOf(stats),
      date: new Date().toISOString(),
    }
  }

  return {
    mode,
    status,
    hud,
    countdownLeft,
    levelConfig,
    lastClear,
    setCombo,
    onCorrectKey,
    onWrongKey,
    addScore,
    beginLevel,
    tickBase,
    levelClearNow,
    gameOverNow,
    getRunRecord,
  }
}
