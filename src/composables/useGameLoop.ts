/**
 * rAF 游戏循环：驱动引擎 tick(dt)。
 * - dt 上限 0.05s，防止切标签页回来后的物理穿透
 * - 页面不可见时自动暂停
 */
export function useGameLoop(onTick: (dt: number) => void) {
  let rafId = 0
  let last = 0
  let running = false

  function frame(t: number) {
    if (!running) return
    const dt = Math.min((t - last) / 1000, 0.05)
    last = t
    if (dt > 0) onTick(dt)
    rafId = requestAnimationFrame(frame)
  }

  function start() {
    if (running) return
    running = true
    last = performance.now()
    rafId = requestAnimationFrame(frame)
  }

  function stop() {
    running = false
    cancelAnimationFrame(rafId)
  }

  function isRunning() {
    return running
  }

  return { start, stop, isRunning }
}
