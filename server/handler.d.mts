import type { IncomingMessage, ServerResponse } from 'node:http'

export interface ArcadeUser {
  id: string
  name: string
  createdAt: string
}

export interface FavoriteWordRecord {
  word: string
  meaning: string
  addedAt: string
}

export interface MemoryEntryRecord {
  word: string
  meaning: string
  stage: number
  dueAt: string
  lastReview: string
  lapses: number
}

export type AuthResult =
  | { user: ArcadeUser; token: string; expiresAt: string; created: boolean }
  | { error: 'invalid_name' | 'invalid_password' | 'wrong_password' }

export interface UserStateRecord {
  user: ArcadeUser
  best: Record<string, unknown>
  settings: { soundOn: boolean; keyboardOn: boolean }
  favorites: FavoriteWordRecord[]
  memory: MemoryEntryRecord[]
}

/**
 * 业务层 store 契约（当前由 SQLite 适配器实现；方法统一返回 Promise，
 * 便于将来替换为 PostgreSQL / MySQL 异步驱动而不改 handler）。
 */
export interface Store {
  NAME_MAX: number
  PASS_MIN: number
  PASS_MAX: number
  SESSION_TTL_MS: number
  DEFAULT_SETTINGS: { soundOn: boolean; keyboardOn: boolean }
  close(): void
  health(): Promise<{ ok: boolean; users: number }>
  listUsers(): Promise<ArcadeUser[]>
  isValidName(raw: unknown): boolean
  isValidPassword(raw: unknown): boolean
  authenticate(name: unknown, password: unknown): Promise<AuthResult>
  verifySession(token: unknown): Promise<{ userId: string; expiresAt: string } | null>
  revokeSession(token: unknown): Promise<boolean>
  getState(id: string): Promise<UserStateRecord | null>
  mergeBest(
    id: string,
    mode: string,
    rec: unknown,
  ): Promise<{ best: Record<string, unknown>; improved: boolean } | { badRequest: true } | null>
  putSettings(
    id: string,
    settings: unknown,
  ): Promise<{ settings: { soundOn: boolean; keyboardOn: boolean } } | { badRequest: true } | null>
  putFavorites(
    id: string,
    favorites: unknown,
  ): Promise<{ favorites: FavoriteWordRecord[] } | { badRequest: true } | null>
  putMemory(
    id: string,
    memory: unknown,
  ): Promise<{ memory: MemoryEntryRecord[] } | { badRequest: true } | null>
}

export function createStore(dataDir: string): Store

export function createApiHandler(
  store: Store,
): (req: IncomingMessage, res: ServerResponse) => Promise<boolean>
