/**
 * 多用户会话：登录 / 记住上次用户 / 离线降级。
 *
 * - 服务可达：按名字进入用户档案（同名即同一人），成绩与设置读写走服务端，
 *   不同浏览器登录同一名字即可同步。
 * - 服务不可达：降级为单机模式，数据退回 localStorage（沿用原行为）。
 */

import { ref } from 'vue'
import type { UserState } from '../services/api'
import * as api from '../services/api'
import { loadJSON, saveJSON } from './useStorage'
import { hydrateScores, loadLocalScores } from './useScores'
import { hydrateSettings } from './useSettings'

/** 存储服务不可达时的单机降级标记 */
export const offline = ref(false)

/** 当前登录用户；offline 模式下为固定伪用户 */
export const currentUser = ref<api.ArcadeUser | null>(null)

const LOCAL_USER = { id: 'local', name: '本地玩家', createdAt: '' }
const REMEMBER_KEY = 'user'

interface RememberedUser {
  id: string
  name: string
}

async function applyState(id: string): Promise<void> {
  const state: UserState = await api.fetchState(id)
  hydrateScores(state.best)
  hydrateSettings(state.settings)
}

/**
 * 应用启动：探测存储服务 → 恢复记住的用户并拉取档案。
 * 保证不抛错，结束后通过 currentUser / offline 判断去向。
 */
export async function bootArcade(): Promise<void> {
  try {
    if (!(await api.isServerAlive())) throw new Error('server unreachable')
  } catch {
    offline.value = true
    currentUser.value = LOCAL_USER
    loadLocalScores()
    return
  }

  // 恢复本浏览器记住的用户（服务端已不存在则回登录屏）
  const remembered = loadJSON<RememberedUser | null>(REMEMBER_KEY, null)
  if (remembered?.id) {
    try {
      await applyState(remembered.id)
      currentUser.value = {
        id: remembered.id,
        name: remembered.name || '玩家',
        createdAt: '',
      }
      return
    } catch {
      saveJSON(REMEMBER_KEY, null)
    }
  }
}

/** 按名字登录（不存在则创建），加载该用户档案并记住 */
export async function signInAs(name: string): Promise<void> {
  const user = await api.signIn(name)
  await applyState(user.id)
  currentUser.value = user
  saveJSON(REMEMBER_KEY, { id: user.id, name: user.name })
}

/** 退出当前用户（回登录屏；不删除任何数据） */
export function signOut(): void {
  currentUser.value = null
  saveJSON(REMEMBER_KEY, null)
}