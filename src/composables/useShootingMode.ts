import { computed, ref, shallowRef, type ComputedRef, type Ref } from 'vue'
import type { Enemy, ModeEngine, WordSource } from '../types'
import { pickDistinctFrom, meaningOf } from '../data/words'
import { createEngineBase } from './engineBase'
import { computeWordPoints } from './useScore'
import { sfx } from './useAudio'
import { sourceWordPool } from './useWordSource'

/**
 * 射击闯关引擎（ZType 风）：
 * - 敌人位置存非响应式数组，逐帧直接写 DOM transform（元素经 registerEnemyEl 注册）
 * - shallowRef 快照仅在成员/typing/锁定变化时替换，驱动 v-for 渲染
 * - 激光/爆炸为短生命响应式列表
 */

export interface Laser {
  id: number
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Explosion {
  id: number
  x: number
  y: number
}

export function useShootingMode(source: WordSource = 'all'): ModeEngine & {
  enemies: Ref<Enemy[]>
  lasers: Ref<Laser[]>
  explosions: Ref<Explosion[]>
  shake: Ref<number>
  errorFlash: Ref<number>
  /** 最近一次按错的键 */
  wrongKey: Ref<string>
  /** 当前锁定目标的单词（未锁定为 ''） */
  lockedWord: ComputedRef<string>
  /** 当前锁定目标的中文释义（未锁定为 ''） */
  lockedMeaning: ComputedRef<string>
  countdownLeft: Ref<number>
  lastClear: { level: number; base: number; timeBonus: number }
  setArenaSize: (w: number, h: number) => void
  registerEnemyEl: (id: number, el: HTMLElement | null) => void
} {
  const base = createEngineBase('shooting')

  // ---- 非响应式游戏状态 ----
  const enemies: Enemy[] = []
  const enemyEls = new Map<number, HTMLElement>()
  const recent = new Set<string>()
  /** 本关词源候选池（null = 全库） */
  let levelPool: string[] | null = null
  let arenaW = 800
  let arenaH = 500
  let uid = 1
  let fxId = 1
  let spawnClock = 0
  let lockedId = -1
  let mistakesInWord = 0
  let hitInvuln = 0 // 被撞后的短暂无敌，避免瞬间连续扣血
  /** 漂移相位（随时间缓变） */
  let driftPhase = 0
  /** 短延时统一登记（激光/爆炸/音效延迟），destroy 时全部清理 */
  const timers = new Set<number>()

  function later(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
  }

  // ---- 渲染状态 ----
  const enemiesSnapshot = shallowRef<Enemy[]>([])
  const lasers = ref<Laser[]>([])
  const explosions = ref<Explosion[]>([])
  const shake = ref(0)
  const errorFlash = ref(0)
  const wrongKey = ref('')

  function syncSnapshot() {
    enemiesSnapshot.value = enemies.map((e) => ({ ...e }))
  }

  const nextKey: ComputedRef<string> = computed(() => {
    // 依赖快照（而非非响应式的 enemies 数组），锁定/输入变化时会重新求值
    const snapshot = enemiesSnapshot.value
    const locked = snapshot.find((e) => e.id === lockedId)
    return locked ? locked.word[locked.typed] ?? '' : ''
  })

  /** 当前锁定目标的单词（未锁定为 ''；锁定变化伴随快照替换，computed 会重算） */
  const lockedWord: ComputedRef<string> = computed(() => {
    const snapshot = enemiesSnapshot.value
    const locked = snapshot.find((e) => e.id === lockedId)
    return locked ? locked.word : ''
  })

  /** 当前锁定目标的中文释义（未锁定为 ''；锁定变化伴随快照替换，computed 会重算） */
  const lockedMeaning: ComputedRef<string> = computed(() =>
    lockedWord.value ? meaningOf(lockedWord.value) : '',
  )

  function setArenaSize(w: number, h: number) {
    arenaW = w
    arenaH = h
  }

  function registerEnemyEl(id: number, el: HTMLElement | null) {
    if (el) enemyEls.set(id, el)
    else enemyEls.delete(id)
  }

  function shipPos() {
    return { x: arenaW / 2, y: arenaH - 64 }
  }

  /** 单词标签的半宽估计（字距 + 内边距），用于让长词不被竞技场边缘裁掉 */
  function labelHalfWidth(word: string) {
    return (word.length * 11 + 20) / 2
  }

  /** 把敌人中心 x 限制在能完整显示单词标签的范围内 */
  function clampX(x: number, word: string) {
    const half = labelHalfWidth(word)
    const min = Math.min(half + 4, arenaW / 2)
    const max = Math.max(arenaW - half - 4, arenaW / 2)
    return Math.max(min, Math.min(max, x))
  }

  function spawnEnemy() {
    const cfg = base.levelConfig.value
    const aliveFirst = new Set(enemies.map((e) => e.word[0]))
    const word = pickDistinctFrom(levelPool, cfg.wordLenMin, cfg.wordLenMax, recent, aliveFirst)
    enemies.push({
      id: uid++,
      word,
      typed: 0,
      x: clampX(arenaW * (0.08 + Math.random() * 0.84), word),
      y: -20,
      locked: false,
    })
    syncSnapshot()
  }

  function spawnLaser(target: Enemy) {
    const s = shipPos()
    const l: Laser = { id: fxId++, x1: s.x, y1: s.y - 20, x2: target.x, y2: target.y }
    lasers.value.push(l)
    later(130, () => {
      lasers.value = lasers.value.filter((x) => x.id !== l.id)
    })
  }

  function spawnExplosion(x: number, y: number) {
    const ex: Explosion = { id: fxId++, x, y }
    explosions.value.push(ex)
    later(520, () => {
      explosions.value = explosions.value.filter((x) => x.id !== ex.id)
    })
  }

  function destroyEnemy(e: Enemy) {
    const pts = computeWordPoints(e.word, e.typed === e.word.length ? mistakesInWord : 0, base.hud.combo)
    base.addScore(pts)
    base.hud.quotaDone++
    spawnLaser(e)
    spawnExplosion(e.x, e.y)
    sfx.shoot()
    later(60, () => sfx.explode())
    const i = enemies.indexOf(e)
    if (i >= 0) enemies.splice(i, 1)
    enemyEls.delete(e.id)
    if (lockedId === e.id) lockedId = -1
    syncSnapshot()
    if (base.hud.quotaDone >= base.hud.quotaTotal) base.levelClearNow()
  }

  function enemyHitsPlayer(e: Enemy) {
    const i = enemies.indexOf(e)
    if (i >= 0) enemies.splice(i, 1)
    enemyEls.delete(e.id)
    if (lockedId === e.id) lockedId = -1
    spawnExplosion(shipPos().x, shipPos().y - 10)
    if (hitInvuln <= 0) {
      base.hud.lives--
      base.setCombo(0)
      hitInvuln = 0.6
      shake.value++
      sfx.hit()
      if (base.hud.lives <= 0) {
        syncSnapshot()
        base.gameOverNow()
        return
      }
    }
    syncSnapshot()
  }

  function clearLevel() {
    enemies.length = 0
    enemyEls.clear()
    lockedId = -1
    lasers.value = []
    explosions.value = []
    syncSnapshot()
  }

  function start(level = 1) {
    base.hud.score = 0
    base.hud.lives = 3
    base.setCombo(0)
    base.beginLevel(level, (cfg) => {
      levelPool = sourceWordPool(source, cfg.wordLenMin, cfg.wordLenMax)
      clearLevel()
      spawnClock = 1.2 // 倒计时结束后稍等片刻再出第一个敌人
    })
  }

  function handleKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (base.status.value === 'playing') base.status.value = 'paused'
      else if (base.status.value === 'paused') base.status.value = 'playing'
      return
    }
    if (e.key === 'Enter') {
      if (base.status.value === 'levelClear') {
        base.beginLevel(base.hud.level + 1, (cfg) => {
          levelPool = sourceWordPool(source, cfg.wordLenMin, cfg.wordLenMax)
          clearLevel()
          spawnClock = 1.2
        })
      }
      return
    }
    if (base.status.value !== 'playing') return

    const key = e.key.toLowerCase()
    if (!/^[a-z]$/.test(key)) return

    const locked = enemies.find((x) => x.id === lockedId)

    if (!locked) {
      // 无锁定：匹配最近一个首字母敌人（离玩家最近 = y 最大）
      let target: Enemy | null = null
      for (const e of enemies) {
        if (e.word[0] === key && (!target || e.y > target.y)) target = e
      }
      if (target) {
        lockedId = target.id
        target.locked = true
        target.typed = 1
        mistakesInWord = 0
        base.onCorrectKey()
        syncSnapshot()
        if (target.typed >= target.word.length) destroyEnemy(target)
      } else {
        base.onWrongKey()
        wrongKey.value = key
        errorFlash.value++
      }
      return
    }

    // 已锁定
    const expected = locked.word[locked.typed]
    if (key === expected) {
      base.onCorrectKey()
      locked.typed++
      syncSnapshot()
      if (locked.typed >= locked.word.length) destroyEnemy(locked)
    } else {
      base.onWrongKey()
      wrongKey.value = key
      mistakesInWord++
      errorFlash.value++
    }
  }

  function tick(dt: number) {
    base.tickBase(dt, (dt2) => {
      const cfg = base.levelConfig.value
      hitInvuln = Math.max(0, hitInvuln - dt2)

      // 生成
      spawnClock += dt2
      if (spawnClock >= cfg.spawnInterval) {
        spawnClock = 0
        if (enemies.length < cfg.maxEnemies) spawnEnemy()
      }

      // 移动：朝玩家方向 + 轻微横向漂移（已锁定的敌人直线加速逼近，制造紧张感）
      const s = shipPos()
      const killY = s.y - 40
      const hit: Enemy[] = []
      for (const e of enemies) {
        const dx = s.x - e.x
        const dy = s.y - e.y
        const dist = Math.hypot(dx, dy) || 1
        const speed = cfg.enemySpeed * (e.locked ? 1.05 : 1)
        const drift = Math.sin(e.id * 2.4 + driftPhase) * speed * 0.2
        e.x += (dx / dist) * speed * dt2 + drift * dt2
        e.y += (dy / dist) * speed * dt2
        // 边界约束（按词长留出标签宽度）
        e.x = clampX(e.x, e.word)
        if (e.y >= killY) hit.push(e)
        // 直接写 DOM，绕过响应式
        const el = enemyEls.get(e.id)
        if (el) el.style.transform = `translate(${e.x - 24}px, ${e.y}px)`
      }
      for (const e of hit) enemyHitsPlayer(e)
    })
    // 快照兜底：若本帧未因成员变化触发过更新，也无需每帧刷新（位置走 DOM）
  }

  function destroy() {
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
    enemyEls.clear()
    enemies.length = 0
    lasers.value = []
    explosions.value = []
  }

  return {
    status: base.status,
    hud: base.hud,
    nextKey,
    lockedWord,
    lockedMeaning,
    start,
    handleKey,
    tick: (dt: number) => {
      driftPhase += dt * 0.7
      tick(dt)
    },
    destroy,
    getRunRecord: base.getRunRecord,
    enemies: enemiesSnapshot,
    lasers,
    explosions,
    shake,
    errorFlash,
    wrongKey,
    countdownLeft: base.countdownLeft,
    lastClear: base.lastClear,
    setArenaSize,
    registerEnemyEl,
  }
}
