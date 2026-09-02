/**
 * 打字统计 — 按整局累计（跨关卡），WPM/准确率由引擎采样进 HUD。
 */

export interface TypingStats {
  totalKeys: number
  correctKeys: number
  /** 正确输入的字符数（WPM 分子） */
  correctChars: number
  /** 累计游戏时长（秒），暂停不计 — 由引擎 tick 累加 */
  elapsed: number
}

export function createTypingStats(): TypingStats {
  return { totalKeys: 0, correctKeys: 0, correctChars: 0, elapsed: 0 }
}

/** 每分钟正确单词数（标准 5 字符 = 1 词） */
export function wpmOf(s: TypingStats): number {
  if (s.elapsed <= 0) return 0
  return Math.round(s.correctChars / 5 / (s.elapsed / 60))
}

export function accuracyOf(s: TypingStats): number {
  if (s.totalKeys === 0) return 1
  return s.correctKeys / s.totalKeys
}
