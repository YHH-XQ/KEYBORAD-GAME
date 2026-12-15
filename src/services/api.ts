/**
 * 服务端存储 API 客户端（同源 /api/*）。
 * 网络层只抛错，不吞——可用性判断与会话逻辑在 useAuth。
 * 档案读写接口均需携带 `Authorization: Bearer <token>`。
 */

import type { BestRecord, FavoriteWord, GameMode, MemoryEntry, Settings } from '../types'

export interface ArcadeUser {
  id: string
  name: string
  createdAt: string
}

export type UserBest = Record<GameMode, BestRecord>

export interface UserState {
  best: UserBest
  settings: Settings
  favorites: FavoriteWord[]
  memory: MemoryEntry[]
}

/** 登录 / 首次注册成功返回的会话凭据（7 天有效） */
export interface SignInResult {
  user: ArcadeUser
  token: string
  expiresAt: string
}

export const EMPTY_RECORD: BestRecord = {
  score: 0,
  level: 0,
  wpm: 0,
  accuracy: 1,
  date: '',
}

/** 带 HTTP 状态码的 API 错误（401 口令错误 / 会话失效，400 参数不合法） */
export class ApiError extends Error {
  status: number
  constructor(path: string, status: number) {
    super(`API ${path} → ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  }
  const res = await fetch('/api' + path, {
    cache: 'no-store',
    ...init,
    headers,
  })
  if (!res.ok) throw new ApiError(path, res.status)
  return (await res.json()) as T
}

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` }
}

/** 存储服务是否可达（探测，用于离线降级；4 秒超时避免启动界面长时间卡住） */
export async function isServerAlive(): Promise<boolean> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  try {
    await request<{ ok: boolean }>('/health', { signal: ctrl.signal })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export function listUsers(): Promise<ArcadeUser[]> {
  return request<{ users: ArcadeUser[] }>('/users').then((r) => r.users)
}

/**
 * 按「玩家名 + 口令」登录（名字不存在则创建并设定口令）。
 * 同名已有档案但口令错误时抛 ApiError(401)。
 */
export function signIn(name: string, password: string): Promise<SignInResult> {
  return request<SignInResult>('/users', {
    method: 'POST',
    body: JSON.stringify({ name, password }),
  })
}

/** 退出登录：服务端吊销当前 token */
export function logout(token: string): Promise<void> {
  return request<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
    headers: bearer(token),
    body: JSON.stringify({}),
  }).then(() => undefined)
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

function normFavoriteList(raw: unknown): FavoriteWord[] {
  if (!Array.isArray(raw)) return []
  const out: FavoriteWord[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const rec = item as Record<string, unknown>
    if (typeof rec.word !== 'string' || !rec.word) continue
    out.push({
      word: rec.word.toLowerCase(),
      meaning: typeof rec.meaning === 'string' ? rec.meaning : '',
      addedAt: typeof rec.addedAt === 'string' ? rec.addedAt : '',
    })
  }
  return out
}

function normMemoryList(raw: unknown): MemoryEntry[] {
  if (!Array.isArray(raw)) return []
  const out: MemoryEntry[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const rec = item as Record<string, unknown>
    if (typeof rec.word !== 'string' || !rec.word) continue
    out.push({
      word: rec.word.toLowerCase(),
      meaning: typeof rec.meaning === 'string' ? rec.meaning : '',
      stage: Math.max(0, Math.round(Number(rec.stage)) || 0),
      dueAt: typeof rec.dueAt === 'string' ? rec.dueAt : '',
      lastReview: typeof rec.lastReview === 'string' ? rec.lastReview : '',
      lapses: Math.max(0, Math.round(Number(rec.lapses)) || 0),
    })
  }
  return out
}

function normState(s: Partial<UserState> | undefined): UserState {
  const best = s?.best
  return {
    best: {
      word: normRecord(best?.word),
      study: normRecord(best?.study),
      meaning: normRecord(best?.meaning),
      shooting: normRecord(best?.shooting),
    },
    settings: {
      soundOn: s?.settings?.soundOn ?? true,
      keyboardOn: s?.settings?.keyboardOn ?? true,
    },
    favorites: normFavoriteList(s?.favorites),
    memory: normMemoryList(s?.memory),
  }
}

export function fetchState(userId: string, token: string): Promise<UserState> {
  return request<Partial<UserState>>(`/users/${encodeURIComponent(userId)}/state`, {
    headers: bearer(token),
  }).then(normState)
}

/** 推送一局成绩；服务端做 max 合并，返回合并后的纪录 */
export function pushBest(
  userId: string,
  mode: GameMode,
  rec: BestRecord,
  token: string,
): Promise<BestRecord> {
  return request<{ best: BestRecord }>(
    `/users/${encodeURIComponent(userId)}/best/${mode}`,
    { method: 'PUT', headers: bearer(token), body: JSON.stringify(rec) },
  ).then((r) => r.best)
}

export function pushSettings(userId: string, settings: Settings, token: string): Promise<void> {
  return request(`/users/${encodeURIComponent(userId)}/settings`, {
    method: 'PUT',
    headers: bearer(token),
    body: JSON.stringify(settings),
  }).then(() => undefined)
}

/** 全量推送收藏列表（服务端清洗后返回最新） */
export function putFavorites(
  userId: string,
  favorites: FavoriteWord[],
  token: string,
): Promise<FavoriteWord[]> {
  return request<{ favorites: FavoriteWord[] }>(
    `/users/${encodeURIComponent(userId)}/favorites`,
    { method: 'PUT', headers: bearer(token), body: JSON.stringify({ favorites }) },
  ).then((r) => r.favorites)
}

/** 全量推送艾宾浩斯记忆进度 */
export function pushMemory(
  userId: string,
  memory: MemoryEntry[],
  token: string,
): Promise<MemoryEntry[]> {
  return request<{ memory: MemoryEntry[] }>(
    `/users/${encodeURIComponent(userId)}/memory`,
    { method: 'PUT', headers: bearer(token), body: JSON.stringify({ memory }) },
  ).then((r) => r.memory)
}
