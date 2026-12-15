/**
 * SQLite 持久化适配器（Node 内置 node:sqlite，零第三方依赖）。
 *
 * 职责边界：建目录 / 打开连接 / PRAGMA / schema 迁移 / 旧版 db.json 一次性导入 /
 * 所有 SQL 读写。只使用可移植的 SQL 子集（见 schema.mjs），对外暴露领域化的持久化方法，
 * store.mjs 的业务规则不感知具体数据库；将来接 PostgreSQL / MySQL 时新增一个同接口适配器即可
 * （store 对外 API 已是 Promise，届时在 store 内 async/await 适配器事务，handler / 前端无需改动）。
 *
 * 对 store.mjs 暴露的接口（同步实现，由 store 包装为 async）：
 *   transaction(fn) / close()
 *   countUsers / listUsers / findUserById / findUserByNameKey / insertUser / updateUserPassword
 *   insertSession / findSession / deleteSession / deleteExpiredSessions
 *   getStateRow / saveState
 */

import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { CREATE_META_SQL, MIGRATIONS, SCHEMA_VERSION } from './schema.mjs'

const SQLITE_DB_FILE = 'arcade.db'
const LEGACY_JSON_FILE = 'db.json'

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isIsoDate(v) {
  return typeof v === 'string' && Number.isFinite(Date.parse(v))
}

/** 可移植的「存在则更新，否则插入」（不依赖 ON CONFLICT / ON DUPLICATE KEY） */
function setMeta(db, key, value) {
  const up = db.prepare('UPDATE meta SET value = ? WHERE key_name = ?').run(value, key)
  if (Number(up.changes) === 0) {
    db.prepare('INSERT INTO meta (key_name, value) VALUES (?, ?)').run(key, value)
  }
}

/** 建表 / 按版本执行增量迁移（每个迁移一个事务，失败回滚） */
function initSchema(db) {
  db.exec(CREATE_META_SQL)
  const row = db.prepare('SELECT value FROM meta WHERE key_name = ?').get('schema_version')
  const current = row ? Number(row.value) || 0 : 0
  if (current > SCHEMA_VERSION) {
    throw new Error(`[db] 数据库 schema 版本 ${current} 高于当前代码支持的 ${SCHEMA_VERSION}，请升级代码`)
  }
  const pending = MIGRATIONS.filter((m) => m.version > current).sort((a, b) => a.version - b.version)
  for (const migration of pending) {
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const sql of migration.statements) db.exec(sql)
      setMeta(db, 'schema_version', String(migration.version))
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}

/**
 * 旧版 JSON 数据一次性导入：
 * - 仅在 meta.json_imported 未标记且目录里存在 db.json 时执行（幂等，可重复调用）；
 * - 导入与标记在同一事务内完成，失败回滚且不动原文件；
 * - 成功后把 db.json 改名为 db.json.migrated-<时间戳> 作为备份，避免下次重复导入；
 * - db.json 损坏或结构异常时直接抛错中止启动，而不是静默当空库覆盖。
 */
function importLegacyJson(db, dataDir) {
  const imported = db.prepare('SELECT value FROM meta WHERE key_name = ?').get('json_imported')
  if (imported) return false
  const jsonFile = path.join(dataDir, LEGACY_JSON_FILE)
  if (!fs.existsSync(jsonFile)) return false

  let raw
  try {
    raw = JSON.parse(fs.readFileSync(jsonFile, 'utf8'))
  } catch (err) {
    throw new Error('[db] 旧版 db.json 解析失败，已中止迁移，请先修复或移走该文件：' + err.message)
  }
  if (!isPlainObject(raw) || !Array.isArray(raw.users) || !isPlainObject(raw.state)) {
    throw new Error('[db] 旧版 db.json 结构不符合预期（缺少 users / state），已中止迁移')
  }

  const now = new Date().toISOString()
  try {
    db.exec('BEGIN IMMEDIATE')
    const insUser = db.prepare(
      'INSERT INTO users (id, name, name_key, created_at, salt, pass_hash) VALUES (?, ?, ?, ?, ?, ?)',
    )
    const insState = db.prepare(
      'INSERT INTO user_state (user_id, best_json, settings_json, favorites_json, memory_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    const insSession = db.prepare(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    )

    const userIds = new Set()
    for (const u of raw.users) {
      if (!isPlainObject(u) || typeof u.id !== 'string' || typeof u.name !== 'string' || !u.name.trim()) {
        throw new Error('users 中存在缺少 id / name 的异常记录')
      }
      insUser.run(
        u.id,
        u.name,
        u.name.trim().toLowerCase(),
        typeof u.createdAt === 'string' ? u.createdAt : now,
        typeof u.salt === 'string' ? u.salt : null,
        typeof u.passHash === 'string' ? u.passHash : null,
      )
      userIds.add(u.id)
    }

    for (const id of userIds) {
      const s = isPlainObject(raw.state[id]) ? raw.state[id] : {}
      insState.run(
        id,
        JSON.stringify(isPlainObject(s.best) ? s.best : {}),
        JSON.stringify(isPlainObject(s.settings) ? s.settings : {}),
        JSON.stringify(Array.isArray(s.favorites) ? s.favorites : []),
        JSON.stringify(Array.isArray(s.memory) ? s.memory : []),
        now,
      )
    }

    if (isPlainObject(raw.sessions)) {
      for (const [token, s] of Object.entries(raw.sessions)) {
        if (!isPlainObject(s) || typeof s.userId !== 'string' || !isIsoDate(s.expiresAt)) continue
        if (!userIds.has(s.userId)) continue
        insSession.run(
          token,
          s.userId,
          isIsoDate(s.createdAt) ? s.createdAt : now,
          s.expiresAt,
        )
      }
    }

    setMeta(db, 'json_imported', now)
    db.exec('COMMIT')
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // 回滚失败（连接可能已异常）时保留原始错误
    }
    throw new Error('[db] 旧版 db.json 导入失败，未改动原文件：' + err.message)
  }

  // 导入成功：改名备份，失败仅告警（meta 已标记，不会重复导入）
  const stamp = now.replace(/[:.]/g, '-')
  const backup = path.join(dataDir, `db.json.migrated-${stamp}`)
  try {
    fs.renameSync(jsonFile, backup)
  } catch (err) {
    console.warn('[db] 旧版 db.json 备份改名失败（数据已导入，不影响使用）：', err.message)
  }
  console.log('[db] 已从旧版 db.json 导入数据 → ' + path.join(dataDir, SQLITE_DB_FILE) + '（备份：' + backup + '）')
  return true
}

export function createSqliteAdapter(dataDir) {
  // SQLite 会创建数据库文件，但需要先保证父目录存在
  fs.mkdirSync(dataDir, { recursive: true })
  const file = path.join(dataDir, SQLITE_DB_FILE)
  const db = new DatabaseSync(file)

  // 连接级设置（其他数据库在各自适配器里对应设置）
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = NORMAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 5000')

  initSchema(db)
  importLegacyJson(db, dataDir)
  // 启动时清理过期会话（SQL 删除，不再全表遍历重写）
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString())

  /** 预编译语句缓存 */
  const stmts = new Map()
  function stmt(sql) {
    let s = stmts.get(sql)
    if (!s) {
      s = db.prepare(sql)
      stmts.set(sql, s)
    }
    return s
  }

  function mapUser(r) {
    if (!r) return null
    return {
      id: r.id,
      name: r.name,
      createdAt: r.created_at,
      salt: r.salt ?? null,
      passHash: r.pass_hash ?? null,
    }
  }

  function parseJson(text, fallback) {
    try {
      const v = JSON.parse(text)
      return v ?? fallback
    } catch {
      return fallback
    }
  }

  return {
    /** 显式事务：fn 为同步函数，抛错即回滚 */
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const out = fn()
        db.exec('COMMIT')
        return out
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },

    /** 关闭连接（WAL 正常 checkpoint） */
    close() {
      try {
        db.close()
      } catch {
        // 已关闭时忽略
      }
    },

    countUsers() {
      return Number(stmt('SELECT COUNT(*) AS n FROM users').get().n)
    },

    listUsers() {
      return stmt('SELECT id, name, created_at FROM users ORDER BY created_at ASC, id ASC')
        .all()
        .map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at }))
    },

    findUserById(id) {
      return mapUser(
        stmt('SELECT id, name, created_at, salt, pass_hash FROM users WHERE id = ?').get(id),
      )
    },

    findUserByNameKey(key) {
      return mapUser(
        stmt('SELECT id, name, created_at, salt, pass_hash FROM users WHERE name_key = ?').get(key),
      )
    },

    insertUser(u) {
      stmt(
        'INSERT INTO users (id, name, name_key, created_at, salt, pass_hash) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(u.id, u.name, u.nameKey, u.createdAt, u.salt ?? null, u.passHash ?? null)
    },

    updateUserPassword(id, salt, passHash) {
      stmt('UPDATE users SET salt = ?, pass_hash = ? WHERE id = ?').run(salt, passHash, id)
    },

    insertSession(s) {
      stmt(
        'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      ).run(s.token, s.userId, s.createdAt, s.expiresAt)
    },

    findSession(token) {
      const r = stmt(
        'SELECT token, user_id, created_at, expires_at FROM sessions WHERE token = ?',
      ).get(token)
      if (!r) return null
      return { token: r.token, userId: r.user_id, createdAt: r.created_at, expiresAt: r.expires_at }
    },

    deleteSession(token) {
      return Number(stmt('DELETE FROM sessions WHERE token = ?').run(token).changes) > 0
    },

    deleteExpiredSessions(nowIso) {
      return Number(stmt('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso).changes)
    },

    /** 读取玩家档案行；不存在返回 null */
    getStateRow(userId) {
      const r = stmt(
        'SELECT best_json, settings_json, favorites_json, memory_json FROM user_state WHERE user_id = ?',
      ).get(userId)
      if (!r) return null
      return {
        best: parseJson(r.best_json, {}),
        settings: parseJson(r.settings_json, {}),
        favorites: parseJson(r.favorites_json, []),
        memory: parseJson(r.memory_json, []),
      }
    },

    /** 写入玩家档案：UPDATE 命中则就地更新，否则 INSERT（可移植写法） */
    saveState(userId, state, updatedAt) {
      const best = JSON.stringify(state.best)
      const settings = JSON.stringify(state.settings)
      const favorites = JSON.stringify(state.favorites)
      const memory = JSON.stringify(state.memory)
      const res = stmt(
        'UPDATE user_state SET best_json = ?, settings_json = ?, favorites_json = ?, memory_json = ?, updated_at = ? WHERE user_id = ?',
      ).run(best, settings, favorites, memory, updatedAt, userId)
      if (Number(res.changes) === 0) {
        stmt(
          'INSERT INTO user_state (user_id, best_json, settings_json, favorites_json, memory_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(userId, best, settings, favorites, memory, updatedAt)
      }
    },
  }
}
