/**
 * 多用户会话：登录 / 记住上次用户 / 退出 / 离线降级。
 *
 * - 服务可达：按「玩家名 + 口令」登录，服务端签发 7 天有效的 token；
 *   后续档案读写都带 `Authorization: Bearer <token>`，token 过期或被吊销即回登录屏。
 *   同一名字 + 口令在任何浏览器登录都是同一份档案。
 * - 服务不可达：降级为单机模式，数据退回 localStorage（沿用原行为）。
 */

import { ref } from 'vue'
import type { UserState } from '../services/api'
import * as api from '../services/api'
import { loadJSON, saveJSON } from './useStorage'
import { hydrateScores, loadLocalScores } from './useScores'
import { hydrateSettings } from './useSettings'
import { hydrateFavorites, loadLocalFavorites } from './useFavorites'
import { hydrateMemory, loadLocalMemory } from './useMemory'

/** 存储服务不可达时的单机降级标记 */
export const offline = ref(false)

/** 当前登录用户；offline 模式下为固定伪用户 */
export const currentUser = ref<api.ArcadeUser | null>(null)

/** 当前会话 token（仅服务端模式下有值） */
export const authToken = ref<string | null>(null)

const LOCAL_USER = { id: 'local', name: '本地玩家', createdAt: '' }
const REMEMBER_KEY = 'user'

interface RememberedUser {
  id: string
  name: string
  token: string
  expiresAt: string
}

function clearRemembered(): void {
  saveJSON(REMEMBER_KEY, null)
}

function isRemembered(v: unknown): v is RememberedUser {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return typeof r.id === 'string' && typeof r.name === 'string' && typeof r.token === 'string'
}

async function applyState(id: string, token: string): Promise<void> {
  const state: UserState = await api.fetchState(id, token)
  hydrateScores(state.best)
  hydrateSettings(state.settings)
  hydrateFavorites(state.favorites)
  hydrateMemory(state.memory)
}

/**
 * 应用启动：探测存储服务 → 恢复记住的会话（7 天内有效）并拉取档案。
 * 保证不抛错，结束后通过 currentUser / offline 判断去向。
 */
export async function bootArcade(): Promise<void> {
  try {
    if (!(await api.isServerAlive())) throw new Error('server unreachable')
  } catch {
    offline.value = true
    currentUser.value = LOCAL_USER
    loadLocalScores()
    loadLocalFavorites()
    loadLocalMemory()
    return
  }

  // 恢复本浏览器记住的用户与会话（过期 / 服务端已吊销 / 用户不存在则回登录屏）
  const remembered = loadJSON<RememberedUser | null>(REMEMBER_KEY, null)
  if (
    isRemembered(remembered) &&
    (!remembered.expiresAt || Date.parse(remembered.expiresAt) > Date.now())
  ) {
    try {
      await applyState(remembered.id, remembered.token)
      authToken.value = remembered.token
      currentUser.value = {
        id: remembered.id,
        name: remembered.name || '玩家',
        createdAt: '',
      }
      return
    } catch {
      // token 失效：落到下方清除记录
    }
  }
  clearRemembered()
}

/**
 * 按「玩家名 + 口令」登录（不存在则创建档案并设定口令，旧档案首次登录绑定口令）。
 * 成功后加载档案并记住会话；口令错误由调用方按 ApiError.status === 401 处理。
 */
export async function signInAs(name: string, password: string): Promise<void> {
  const res = await api.signIn(name, password)
  try {
    await applyState(res.user.id, res.token)
  } catch (err) {
    // 拉取档案失败：吊销刚签发的会话，避免留下孤儿 token
    void api.logout(res.token).catch(() => {})
    throw err
  }
  authToken.value = res.token
  currentUser.value = res.user
  saveJSON(REMEMBER_KEY, {
    id: res.user.id,
    name: res.user.name,
    token: res.token,
    expiresAt: res.expiresAt,
  })
}

/** 退出当前用户：吊销服务端会话、清除记住的登录（不删除任何档案数据） */
export function signOut(): void {
  const token = authToken.value
  authToken.value = null
  currentUser.value = null
  clearRemembered()
  if (token) api.logout(token).catch(() => {})
}
