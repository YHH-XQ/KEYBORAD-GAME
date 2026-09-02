import { reactive, watch } from 'vue'
import type { Settings } from '../types'
import { loadJSON, saveJSON } from './useStorage'
import { pushSettings } from '../services/api'
import { currentUser, offline } from './useAuth'

const DEFAULTS: Settings = { soundOn: true, keyboardOn: true }

// 服务端档案注入期间抑制回推，避免"拉取 → 立刻推回"的空转
let hydrating = false

/**
 * 全局响应式设置：先以 localStorage 初始化（离线可用），
 * 登录后由服务端档案覆盖；此后每次变更本地缓存 + 推送服务端。
 */
export const settings = reactive<Settings>(loadJSON('settings', { ...DEFAULTS }))

/** 登录后：用服务端设置覆盖（不触发回推） */
export function hydrateSettings(s: Settings): void {
  hydrating = true
  try {
    settings.soundOn = s.soundOn ?? DEFAULTS.soundOn
    settings.keyboardOn = s.keyboardOn ?? DEFAULTS.keyboardOn
    saveJSON('settings', { ...settings })
  } finally {
    hydrating = false
  }
}

watch(
  () => ({ ...settings }),
  (s) => {
    if (hydrating) return
    saveJSON('settings', s)
    if (offline.value || !currentUser.value) return
    pushSettings(currentUser.value.id, s).catch((err) => {
      console.warn('[settings] 同步设置失败（本地已保存）', err)
    })
  },
  { flush: 'sync' },
)
