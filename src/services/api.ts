/**
 * 服务端存储 API 客户端（同源 /api/*）。
 * 网络层只抛错，不吞——可用性判断与会话逻辑在 useAuth。
 */

import type { BestRecord, GameMode, Settings } from '../types'

export interface ArcadeUser {
  id: string
  name: string
  createdAt: string
}

export type UserBest = Record<GameMode, BestRecord>

export interface UserState {
  best: UserBest
  settings: Settings
}

export const EMPTY_RECORD: BestRecord = {
  score: 0,
  level: 0,
  wpm: 0,
  accuracy: 1,
  date: '',
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    ...init,
  })
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`)
  return (await res.json()) as T
}

/** 存储服务是否可达（探测，用于离线降级） */
export async function isServerAlive(): Promise<boolean> {
  try {
    await request<{ ok: boolean }>('/health')
    return true
  } catch {
    return false
  }
}

export function listUsers(): Promise<ArcadeUser[]> {
  return request<{ users: ArcadeUser[] }>('/users').then((r) => r.users)
}

/** 按名字进入（不存在则创建）；同一名字在任意浏览器登录即同一档案 */
export function signIn(name: string): Promise<ArcadeUser> {
  return request<{ user: ArcadeUser }>('/users', {
    method: 'POST',
    body: JSON.stringify({ name }),
  }).then((r) => r.user)
}

function normRecord(r: Partial<BestRecord> | undefined): BestRecord {
  return {
    score: Number(r?.score) || 0,
    level: Number(r?.level) || 0,
    wpm: Number(r?.wpm) || 0,
    accuracy: Number.isFinite(Number(r?.accuracy)) ? Number(r?.accuracy) : 1,
    date: typeof r?.date === 'string' ? r.date : '',
  }
}

function normState(s: Partial<UserState> | undefined): UserState {
  const best = s?.best
  return {
    best: {
      word: normRecord(best?.word),
      study: normRecord(best?.study),
      shooting: normRecord(best?.shooting),
    },
    settings: {
      soundOn: s?.settings?.soundOn ?? true,
      keyboardOn: s?.settings?.keyboardOn ?? true,
    },
  }
}

export function fetchState(userId: string): Promise<UserState> {
  return request<Partial<UserState>>(`/users/${encodeURIComponent(userId)}/state`).then(normState)
}

/** 推送一局成绩；服务端做 max 合并，返回合并后的纪录 */
export function pushBest(userId: string, mode: GameMode, rec: BestRecord): Promise<BestRecord> {
  return request<{ best: BestRecord }>(
    `/users/${encodeURIComponent(userId)}/best/${mode}`,
    { method: 'PUT', body: JSON.stringify(rec) },
  ).then((r) => r.best)
}

export function pushSettings(userId: string, settings: Settings): Promise<void> {
  return request(
    `/users/${encodeURIComponent(userId)}/settings`,
    { method: 'PUT', body: JSON.stringify(settings) },
  ).then(() => undefined)
}