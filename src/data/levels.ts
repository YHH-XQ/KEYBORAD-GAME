import type { LevelConfig } from '../types'

interface LevelRow {
  quota: number
  wordLenMin: number
  wordLenMax: number
  timeLimit: number
  spawnInterval: number
  enemySpeed: number
  maxEnemies: number
}

/** 1~12 级难度表，两模式共用核心（配额/词长/时限），射击模式附加生成参数 */
const LEVEL_TABLE: LevelRow[] = [
  { quota: 5,  wordLenMin: 3, wordLenMax: 4,  timeLimit: 60, spawnInterval: 3.0, enemySpeed: 30,  maxEnemies: 3 },
  { quota: 8,  wordLenMin: 3, wordLenMax: 5,  timeLimit: 60, spawnInterval: 2.8, enemySpeed: 35,  maxEnemies: 4 },
  { quota: 10, wordLenMin: 4, wordLenMax: 5,  timeLimit: 65, spawnInterval: 2.6, enemySpeed: 42,  maxEnemies: 4 },
  { quota: 12, wordLenMin: 4, wordLenMax: 6,  timeLimit: 70, spawnInterval: 2.4, enemySpeed: 50,  maxEnemies: 5 },
  { quota: 15, wordLenMin: 4, wordLenMax: 6,  timeLimit: 70, spawnInterval: 2.2, enemySpeed: 58,  maxEnemies: 5 },
  { quota: 18, wordLenMin: 5, wordLenMax: 7,  timeLimit: 75, spawnInterval: 2.0, enemySpeed: 66,  maxEnemies: 6 },
  { quota: 20, wordLenMin: 5, wordLenMax: 7,  timeLimit: 75, spawnInterval: 1.9, enemySpeed: 75,  maxEnemies: 6 },
  { quota: 22, wordLenMin: 5, wordLenMax: 8,  timeLimit: 80, spawnInterval: 1.8, enemySpeed: 85,  maxEnemies: 7 },
  { quota: 25, wordLenMin: 6, wordLenMax: 8,  timeLimit: 80, spawnInterval: 1.7, enemySpeed: 95,  maxEnemies: 7 },
  { quota: 28, wordLenMin: 6, wordLenMax: 9,  timeLimit: 85, spawnInterval: 1.6, enemySpeed: 105, maxEnemies: 8 },
  { quota: 30, wordLenMin: 6, wordLenMax: 9,  timeLimit: 85, spawnInterval: 1.5, enemySpeed: 115, maxEnemies: 8 },
  { quota: 32, wordLenMin: 7, wordLenMax: 10, timeLimit: 90, spawnInterval: 1.4, enemySpeed: 128, maxEnemies: 9 },
]

/** 12 级以后无尽外推 */
function extrapolate(level: number): LevelRow {
  const l = level - 12
  return {
    quota: 32 + 2 * l,
    wordLenMin: 7,
    wordLenMax: 10,
    timeLimit: 90 + 2 * l,
    spawnInterval: Math.max(0.9, 1.4 - 0.05 * l),
    enemySpeed: Math.min(220, Math.round(128 * Math.pow(1.06, l))),
    maxEnemies: Math.min(12, 9 + Math.floor(l / 2)),
  }
}

export function getLevelConfig(level: number): LevelConfig {
  const row = level <= LEVEL_TABLE.length ? LEVEL_TABLE[level - 1] : extrapolate(level)
  return {
    level,
    quota: row.quota,
    timeLimit: row.timeLimit,
    wordLenMin: row.wordLenMin,
    wordLenMax: row.wordLenMax,
    spawnInterval: row.spawnInterval,
    enemySpeed: row.enemySpeed,
    maxEnemies: row.maxEnemies,
  }
}
