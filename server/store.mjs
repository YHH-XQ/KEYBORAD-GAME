/**
 * 业务层（对外保持原有 createStore 接口，内部改为 SQLite 持久化）。
 *
 * 职责：校验 / 口令哈希（scrypt + 随机盐）/ 会话签发与吊销 / 档案合并规则 / 收藏与记忆清洗。
 * 持久化全部委托给 `server/db/sqlite.mjs` 适配器（可移植 SQL 子集 + 显式事务）。
 *
 * 兼容性约定：
 * - 对外方法统一返回 Promise（async）：现在适配器是同步的 node:sqlite，
 *   将来换成 PostgreSQL / MySQL 异步驱动时 store 签名不变，handler 与前端无需改动；
 * - 旧版 `server/data/db.json` 在首次启动时由适配器自动导入并改名备份。
 *
 * 账号与会话：
 * - 口令用 scrypt + 每用户随机盐哈希存储，明文不落盘、不返回给任何接口；
 * - 登录成功签发随机 token，有效期 SESSION_TTL_MS（7 天），过期会话自动清理；
 * - 退出登录立即吊销该 token；
 * - 旧版本「仅玩家名」的档案没有口令，首次携带口令登录时绑定口令（一次性认领）。
 */

import crypto from 'node:crypto'
import { createSqliteAdapter } from './db/sqlite.mjs'

const EMPTY_RECORD = { score: 0, level: 0, wpm: 0, accuracy: 1, date: '' }
const DEFAULT_SETTINGS = { soundOn: true, keyboardOn: true }
const NAME_MAX = 24
const PASS_MIN = 4
const PASS_MAX = 64
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const TOKEN_RE = /^[0-9a-f]{64}$/
const MAX_FAVORITES = 3000
const MAX_MEMORY = 4000
const MAX_STAGE = 10
const WORD_RE = /^[a-z]+$/
const MODES = ['word', 'study', 'meaning', 'shooting']

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function clampInt(v, min, max) {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

function normName(raw) {
  if (typeof raw !== 'string') return ''
  return raw.trim().slice(0, NAME_MAX)
}

function normPassword(raw) {
  return typeof raw === 'string' ? raw : ''
}

function normWord(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

function isIsoDate(v) {
  return typeof v === 'string' && Number.isFinite(Date.parse(v))
}

/** scrypt 哈希（64 字节十六进制） */
function hashPassword(password, saltHex) {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex')
}

/** 生成新盐与口令哈希 */
function hashNewPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  return { salt, passHash: hashPassword(password, salt) }
}

/** 恒定时间校验口令 */
function verifyPassword(password, user) {
  if (typeof user.passHash !== 'string' || typeof user.salt !== 'string') return false
  let expected
  try {
    expected = Buffer.from(user.passHash, 'hex')
  } catch {
    return false
  }
  const actual = crypto.scryptSync(password, Buffer.from(user.salt, 'hex'), 64)
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
}

/** 对外暴露的用户信息：绝不含盐与口令哈希 */
function publicUser(u) {
  return { id: u.id, name: u.name, createdAt: u.createdAt }
}

/** 清洗收藏列表：小写纯字母、按 word 去重、保序、限量 */
function normalizeFavorites(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const out = []
  for (const item of raw) {
    if (!isPlainObject(item)) continue
    const word = normWord(item.word)
    if (!word || !WORD_RE.test(word) || seen.has(word)) continue
    seen.add(word)
    out.push({
      word,
      meaning: typeof item.meaning === 'string' ? item.meaning.slice(0, 200) : '',
      addedAt: isIsoDate(item.addedAt) ? item.addedAt : new Date().toISOString(),
    })
    if (out.length >= MAX_FAVORITES) break
  }
  return out
}

/** 清洗记忆列表：同词保留 lastReview 更晚的一条，限量 */
function normalizeMemory(raw) {
  if (!Array.isArray(raw)) return []
  const byWord = new Map()
  for (const item of raw) {
    if (!isPlainObject(item)) continue
    const word = normWord(item.word)
    if (!word || !WORD_RE.test(word)) continue
    const now = new Date().toISOString()
    const entry = {
      word,
      meaning: typeof item.meaning === 'string' ? item.meaning.slice(0, 200) : '',
      stage: clampInt(item.stage, 0, MAX_STAGE),
      dueAt: isIsoDate(item.dueAt) ? item.dueAt : now,
      lastReview: isIsoDate(item.lastReview) ? item.lastReview : now,
      lapses: clampInt(item.lapses, 0, 9999),
    }
    const prev = byWord.get(word)
    if (!prev || Date.parse(entry.lastReview) >= Date.parse(prev.lastReview)) {
      byWord.set(word, entry)
    }
  }
  return [...byWord.values()].slice(0, MAX_MEMORY)
}

/** 空档案（新用户初始值 / 缺失字段兜底） */
function freshState() {
  const best = {}
  for (const mode of MODES) best[mode] = { ...EMPTY_RECORD }
  return { best, settings: { ...DEFAULT_SETTINGS }, favorites: [], memory: [] }
}

/** 把存储层读出的原始档案规范化为完整结构（默认值、清洗、限量） */
function normalizeState(raw) {
  const state = isPlainObject(raw) ? raw : {}
  const bestIn = isPlainObject(state.best) ? state.best : {}
  const out = {
    best: {},
    settings: { ...DEFAULT_SETTINGS },
    favorites: normalizeFavorites(state.favorites),
    memory: normalizeMemory(state.memory),
  }
  for (const mode of MODES) {
    const r = bestIn[mode]
    out.best[mode] =
      isPlainObject(r) && Number.isFinite(Number(r.score))
        ? { ...EMPTY_RECORD, ...r }
        : { ...EMPTY_RECORD }
  }
  const s = state.settings
  if (isPlainObject(s) && typeof s.soundOn === 'boolean' && typeof s.keyboardOn === 'boolean') {
    out.settings = { soundOn: s.soundOn, keyboardOn: s.keyboardOn }
  }
  return out
}

/** 校验/清洗旧数据导出（保持原导出以防外部引用） */
export function normalizeName(raw) {
  return normName(raw)
}

export function isValidName(raw) {
  const n = normName(raw)
  return n.length > 0
}

/** 口令规则：4-64 个字符，且不能全为空白 */
export function isValidPassword(raw) {
  const p = normPassword(raw)
  return p.length >= PASS_MIN && p.length <= PASS_MAX && p.trim().length >= PASS_MIN
}

export function createStore(dataDir) {
  const adapter = createSqliteAdapter(dataDir)

  function findUserByName(rawName) {
    return adapter.findUserByNameKey(normName(rawName).toLowerCase())
  }

  /** 签发新会话（7 天有效）；调用方负责放在事务里或单独落库 */
  function issueSession(userId) {
    const now = Date.now()
    const createdAt = new Date(now).toISOString()
    const expiresAt = new Date(now + SESSION_TTL_MS).toISOString()
    const token = crypto.randomBytes(32).toString('hex')
    adapter.insertSession({ token, userId, createdAt, expiresAt })
    return { token, expiresAt }
  }

  return {
    /** 名称/口令校验与常量，供 handler 复用 */
    isValidName,
    isValidPassword,
    NAME_MAX,
    PASS_MIN,
    PASS_MAX,
    SESSION_TTL_MS,
    DEFAULT_SETTINGS,

    /** 关闭数据库连接（进程退出时调用） */
    close() {
      adapter.close()
    },

    async health() {
      return { ok: true, users: adapter.countUsers() }
    },

    async listUsers() {
      return adapter.listUsers()
    },

    /**
     * 按「玩家名 + 口令」登录（名字不存在则创建并设定口令；旧档案首次带口令登录时绑定口令）。
     * 返回 { user, token, expiresAt, created } 或 { error }。
     * 建号、绑定口令与签发会话在同一事务内完成。
     */
    async authenticate(rawName, rawPassword) {
      if (!isValidName(rawName)) return { error: 'invalid_name' }
      if (!isValidPassword(rawPassword)) return { error: 'invalid_password' }
      const password = normPassword(rawPassword)
      return adapter.transaction(() => {
        let user = findUserByName(rawName)
        let created = false
        if (!user) {
          const name = normName(rawName)
          const { salt, passHash } = hashNewPassword(password)
          user = {
            id: 'u_' + crypto.randomBytes(6).toString('hex'),
            name,
            createdAt: new Date().toISOString(),
            salt,
            passHash,
          }
          adapter.insertUser({ ...user, nameKey: name.toLowerCase() })
          adapter.saveState(user.id, freshState(), user.createdAt)
          created = true
        } else if (typeof user.passHash !== 'string' || typeof user.salt !== 'string') {
          // 旧版无口令档案：首次登录时认领并绑定口令
          const { salt, passHash } = hashNewPassword(password)
          adapter.updateUserPassword(user.id, salt, passHash)
          user = { ...user, salt, passHash }
        } else if (!verifyPassword(password, user)) {
          return { error: 'wrong_password' }
        }
        const { token, expiresAt } = issueSession(user.id)
        return { user: publicUser(user), token, expiresAt, created }
      })
    },

    /** 校验会话：不存在 / 已过期 / 用户不存在 → null（过期项顺手删除） */
    async verifySession(token) {
      if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null
      const session = adapter.findSession(token)
      if (!session) return null
      const expired =
        !isIsoDate(session.expiresAt) || Date.parse(session.expiresAt) <= Date.now()
      if (expired || !adapter.findUserById(session.userId)) {
        adapter.deleteSession(token)
        return null
      }
      return { userId: session.userId, expiresAt: session.expiresAt }
    },

    /** 退出登录：吊销单个会话 */
    async revokeSession(token) {
      if (typeof token !== 'string' || !TOKEN_RE.test(token)) return false
      return adapter.deleteSession(token)
    },

    async getState(id) {
      const user = adapter.findUserById(id)
      if (!user) return null
      const state = normalizeState(adapter.getStateRow(id))
      return {
        user: publicUser(user),
        best: state.best,
        settings: state.settings,
        favorites: state.favorites.map((f) => ({ ...f })),
        memory: state.memory.map((e) => ({ ...e })),
      }
    },

    /**
     * 合并提交一局成绩：分数为主、最高关卡为次；WPM 取更高、
     * 准确率与日期取本局。与前端 submitRun 逻辑一致，保证
     * 并发提交时只增不减（事务内读改写）。
     */
    async mergeBest(id, mode, rec) {
      if (!MODES.includes(mode)) return null
      return adapter.transaction(() => {
        if (!adapter.findUserById(id)) return null
        if (
          !isPlainObject(rec) ||
          !Number.isFinite(Number(rec.score)) ||
          !Number.isFinite(Number(rec.level)) ||
          !Number.isFinite(Number(rec.wpm)) ||
          !Number.isFinite(Number(rec.accuracy)) ||
          typeof rec.date !== 'string'
        ) {
          return { badRequest: true }
        }
        const incoming = {
          score: clampInt(rec.score, 0, 1e9),
          level: clampInt(rec.level, 0, 9999),
          wpm: clampInt(rec.wpm, 0, 9999),
          accuracy: Math.min(1, Math.max(0, Number(rec.accuracy))),
          date: String(rec.date).slice(0, 40),
        }
        const state = normalizeState(adapter.getStateRow(id))
        const cur = state.best[mode]
        const better =
          incoming.score > cur.score ||
          (incoming.score === cur.score && incoming.level > cur.level)
        if (better) {
          state.best[mode] = {
            score: Math.max(incoming.score, cur.score),
            level: Math.max(incoming.level, cur.level),
            wpm: Math.max(incoming.wpm, cur.wpm),
            accuracy: incoming.accuracy,
            date: incoming.date,
          }
          adapter.saveState(id, state, new Date().toISOString())
        }
        return { best: { ...state.best[mode] }, improved: better }
      })
    },

    async putSettings(id, settings) {
      return adapter.transaction(() => {
        if (!adapter.findUserById(id)) return null
        if (
          !isPlainObject(settings) ||
          typeof settings.soundOn !== 'boolean' ||
          typeof settings.keyboardOn !== 'boolean'
        ) {
          return { badRequest: true }
        }
        const state = normalizeState(adapter.getStateRow(id))
        state.settings = { soundOn: settings.soundOn, keyboardOn: settings.keyboardOn }
        adapter.saveState(id, state, new Date().toISOString())
        return { settings: { ...state.settings } }
      })
    },

    /** 全量替换收藏列表（服务端做清洗与限量） */
    async putFavorites(id, favorites) {
      return adapter.transaction(() => {
        if (!adapter.findUserById(id)) return null
        if (!Array.isArray(favorites)) return { badRequest: true }
        const state = normalizeState(adapter.getStateRow(id))
        state.favorites = normalizeFavorites(favorites)
        adapter.saveState(id, state, new Date().toISOString())
        return { favorites: state.favorites.map((f) => ({ ...f })) }
      })
    },

    /** 全量替换记忆进度（服务端做清洗与去重） */
    async putMemory(id, memory) {
      return adapter.transaction(() => {
        if (!adapter.findUserById(id)) return null
        if (!Array.isArray(memory)) return { badRequest: true }
        const state = normalizeState(adapter.getStateRow(id))
        state.memory = normalizeMemory(memory)
        adapter.saveState(id, state, new Date().toISOString())
        return { memory: state.memory.map((e) => ({ ...e })) }
      })
    },
  }
}
