import type { IncomingMessage, ServerResponse } from 'node:http'

export interface ArcadeUser {
  id: string
  name: string
  createdAt: string
}

export interface Store {
  NAME_MAX: number
  DEFAULT_SETTINGS: { soundOn: boolean; keyboardOn: boolean }
  health(): { ok: boolean; users: number }
  listUsers(): ArcadeUser[]
  isValidName(raw: unknown): boolean
  findUserByName(name: string): ArcadeUser | null
  createUser(name: string): ArcadeUser
  getUser(id: string): ArcadeUser | null
  getState(id: string): {
    user: ArcadeUser
    best: Record<string, unknown>
    settings: { soundOn: boolean; keyboardOn: boolean }
  } | null
  mergeBest(
    id: string,
    mode: string,
    rec: unknown,
  ): { best: Record<string, unknown>; improved: boolean } | { badRequest: true } | null
  putSettings(
    id: string,
    settings: unknown,
  ): { settings: { soundOn: boolean; keyboardOn: boolean } } | { badRequest: true } | null
}

export function createStore(dataDir: string): Store

export function createApiHandler(
  store: Store,
): (req: IncomingMessage, res: ServerResponse) => Promise<boolean>