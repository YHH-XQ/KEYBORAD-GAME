/**
 * 数据层：JSON 文件持久化（零依赖）。
 *
 * db.json 结构：
 * {
 *   "version": 1,
 *   "users":  [{ "id", "name", "createdAt" }],
 *   "state":  { "<userId>": { "best": { word, shooting }, "settings": {...} } }
 * }
 *
 * 所有写入先落临时文件再原子 rename，避免进程中断留下半截文件。
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const EMPTY_RECORD = { score: 0, level: 0, wpm: 0, accuracy: 1, date: '' }
const DEFAULT_SETTINGS = { soundOn: true, keyboardOn: true }
const NAME_MAX = 24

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

export function normalizeName(raw) {
  return normName(raw)
}

export function isValidName(raw) {
  const n = normName(raw)
  return n.length > 0
}

export function createStore(dataDir) {
  const file = path.join(dataDir, 'db.json')

  function emptyDb() {
    return { version: 1, users: [], state: {} }
  }

  function load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (isPlainObject(parsed) && Array.isArray(parsed.users) && isPlainObject(parsed.state)) {
        return { version: 1, users: parsed.users, state: parsed.state }
      }
    } catch {
      // 文件不存在或损坏 → 从空库开始
    }
    return emptyDb()
  }

  let db = load()

  function save() {
    fs.mkdirSync(dataDir, { recursive: true })
    const tmp = file + '.tmp-' + process.pid
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8')
    fs.renameSync(tmp, file)
  }

  function findUser(id) {
    return db.users.find((u) => u.id === id) || null
  }

  function ensureState(id) {
    let s = db.state[id]
    if (!isPlainObject(s)) s = db.state[id] = {}
    if (!isPlainObject(s.best)) s.best = {}
    for (const mode of ['word', 'study', 'shooting']) {
      const r = s.best[mode]
      s.best[mode] =
        isPlainObject(r) && Number.isFinite(Number(r.score))
          ? { ...EMPTY_RECORD, ...r }
          : { ...EMPTY_RECORD }
    }
    s.settings =
      isPlainObject(s.settings) &&
      typeof s.settings.soundOn === 'boolean' &&
      typeof s.settings.keyboardOn === 'boolean'
        ? { soundOn: s.settings.soundOn, keyboardOn: s.settings.keyboardOn }
        : { ...DEFAULT_SETTINGS }
    return s
  }

  return {
    /** 名称校验，供 handler 复用 */
    isValidName,
    NAME_MAX,
    DEFAULT_SETTINGS,

    health() {
      return { ok: true, users: db.users.length }
    },

    listUsers() {
      return [...db.users].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    },

    findUserByName(name) {
      const key = normName(name).toLowerCase()
      return db.users.find((u) => u.name.toLowerCase() === key) || null
    },

    createUser(name) {
      const n = normName(name)
      const user = {
        id: 'u_' + crypto.randomBytes(6).toString('hex'),
        name: n,
        createdAt: new Date().toISOString(),
      }
      db.users.push(user)
      ensureState(user.id)
      save()
      return user
    },

    getUser(id) {
      return findUser(id)
    },

    getState(id) {
      const user = findUser(id)
      if (!user) return null
      const s = ensureState(id)
      return {
        user,
        best: {
          word: { ...s.best.word },
          study: { ...s.best.study },
          shooting: { ...s.best.shooting },
        },
        settings: { ...s.settings },
      }
    },

    /**
     * 合并提交一局成绩：分数为主、最高关卡为次；WPM 取更高、
     * 准确率与日期取本局。与前端 submitRun 逻辑一致，保证
     * 多浏览器并发提交时只增不减。
     */
    mergeBest(id, mode, rec) {
      if (!findUser(id)) return null
      if (mode !== 'word' && mode !== 'study' && mode !== 'shooting') return null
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
      const s = ensureState(id)
      const cur = s.best[mode]
      const better =
        incoming.score > cur.score ||
        (incoming.score === cur.score && incoming.level > cur.level)
      if (better) {
        s.best[mode] = {
          score: Math.max(incoming.score, cur.score),
          level: Math.max(incoming.level, cur.level),
          wpm: Math.max(incoming.wpm, cur.wpm),
          accuracy: incoming.accuracy,
          date: incoming.date,
        }
        save()
      }
      return { best: { ...s.best[mode] }, improved: better }
    },

    putSettings(id, settings) {
      if (!findUser(id)) return null
      if (
        !isPlainObject(settings) ||
        typeof settings.soundOn !== 'boolean' ||
        typeof settings.keyboardOn !== 'boolean'
      ) {
        return { badRequest: true }
      }
      const s = ensureState(id)
      s.settings = { soundOn: settings.soundOn, keyboardOn: settings.keyboardOn }
      save()
      return { settings: { ...s.settings } }
    },
  }
}