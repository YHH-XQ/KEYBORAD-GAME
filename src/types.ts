import type { ComputedRef, Ref } from 'vue'

export type GameMode = 'word' | 'study' | 'meaning' | 'shooting'

/** 背单词玩法：默写 / 抄写 / 选择 */
export type StudyStyle = 'dictation' | 'copy' | 'quiz'

/** 背单词错词（word + 释义，本局去重） */
export interface StudyMissed {
  word: string
  meaning: string
}

/** 出题词源：全库 / 我的收藏 / 艾宾浩斯待复习 */
export type WordSource = 'all' | 'favorites' | 'review'

/** 收藏单词 */
export interface FavoriteWord {
  word: string
  meaning: string
  /** ISO 时间 */
  addedAt: string
}

/** 艾宾浩斯记忆条目（每个词一条） */
export interface MemoryEntry {
  word: string
  meaning: string
  /** 连续答对次数（0 = 刚遗忘/重新开始） */
  stage: number
  /** 下次复习时间（ISO） */
  dueAt: string
  /** 最近一次复习时间（ISO） */
  lastReview: string
  /** 累计答错次数 */
  lapses: number
}

export type GameStatus = 'countdown' | 'playing' | 'paused' | 'levelClear' | 'gameOver'

export interface LevelConfig {
  level: number
  /** 配额：单词模式 = 完成单词数，射击模式 = 消灭敌人数 */
  quota: number
  /** 整关总时限（秒） */
  timeLimit: number
  wordLenMin: number
  wordLenMax: number
  /** 射击模式：生成间隔（秒） */
  spawnInterval: number
  /** 射击模式：敌速（px/s） */
  enemySpeed: number
  /** 射击模式：同屏敌人上限 */
  maxEnemies: number
}

export interface Enemy {
  id: number
  word: string
  /** 已正确输入的字符数 */
  typed: number
  /** 竞技场内像素坐标（左上角基准） */
  x: number
  y: number
  /** 是否为当前锁定目标 */
  locked: boolean
}

export interface HudState {
  score: number
  combo: number
  multiplier: number
  wpm: number
  accuracy: number
  level: number
  quotaDone: number
  quotaTotal: number
  timeLeft: number
  timeLimit: number
  /** 单词模式无生命概念，显示层隐藏 */
  lives: number
}

export interface BestRecord {
  score: number
  level: number
  wpm: number
  accuracy: number
  date: string
}

export interface Settings {
  soundOn: boolean
  keyboardOn: boolean
}

export interface LevelClearInfo {
  level: number
  /** 过关时（含时间奖励前）的累计得分 */
  base: number
  timeBonus: number
}

export interface ModeEngine {
  status: Ref<GameStatus>
  hud: HudState
  /** 虚拟键盘高亮的下一个按键（小写字母，'' = 无） */
  nextKey: ComputedRef<string>
  /** 倒计时剩余秒数（status === 'countdown' 时有效） */
  countdownLeft: Ref<number>
  /** 最近一次过关的得分明细 */
  lastClear: LevelClearInfo
  /** 错误闪红触发器（递增计数驱动动画） */
  errorFlash: Ref<number>
  /** 最近一次按错的键 */
  wrongKey: Ref<string>
  /** 从第 level 关开始（默认第 1 关，先进入倒计时） */
  start(level?: number): void
  /** 处理过滤后的键盘事件（a-z / Escape / Enter） */
  handleKey(e: KeyboardEvent): void
  /** 由 useGameLoop 驱动的帧更新 */
  tick(dt: number): void
  destroy(): void
  /** 整局结束后的成绩 */
  getRunRecord(): BestRecord
}

export const EMPTY_BEST: BestRecord = {
  score: 0,
  level: 0,
  wpm: 0,
  accuracy: 1,
  date: '',
}
