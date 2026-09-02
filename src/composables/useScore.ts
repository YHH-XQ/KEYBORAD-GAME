/**
 * 计分与连击（纯逻辑，两模式共用）
 */

export function multiplierFor(combo: number): number {
  if (combo < 5) return 1
  if (combo < 10) return 1.5
  if (combo < 20) return 2
  if (combo < 35) return 3
  return 4
}

/**
 * 完成一个单词的得分。
 * @param word 完成的单词
 * @param mistakes 该词期间错误按键次数（0 = perfect 奖励）
 * @param combo 当前连击数
 */
export function computeWordPoints(word: string, mistakes: number, combo: number): number {
  const base = word.length * 10
  const perfect = mistakes === 0 ? base * 0.5 : 0
  return Math.round((base + perfect) * multiplierFor(combo))
}

/** 过关时间奖励 */
export function computeTimeBonus(timeLeft: number, level: number): number {
  return Math.round(timeLeft * 25 * level)
}
