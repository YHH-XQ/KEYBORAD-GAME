/**
 * 数据库结构定义（可移植 SQL 子集，当前由 SQLite 执行）。
 *
 * 为了将来能平滑迁移到 PostgreSQL / MySQL，遵守以下约束：
 * - 只用三种数据库都支持的类型：VARCHAR(n) / TEXT；不用自增列、ENUM、BOOLEAN、JSON 类型；
 * - 时间统一存 UTC ISO-8601 字符串（toISOString），字典序即时间序；
 * - 玩家名唯一性由应用层小写化后的 name_key 保证，不依赖各库排序规则；
 * - user_state 的四个字段以 JSON 文本存储，保持「整份档案读写」的现有接口形状；
 *   将来若需要排行榜、搜索等跨用户查询，再拆成关系表并做一次数据迁移；
 * - 不使用 SQLite 专有语法（INSERT OR REPLACE / datetime('now') / ON CONFLICT 等）：
 *   写入统一走「显式事务（BEGIN IMMEDIATE / COMMIT / ROLLBACK）+ UPDATE 未命中再 INSERT」。
 *
 * 迁移 PostgreSQL / MySQL 时：替换 `server/db/sqlite.mjs` 适配器（连接、`?` 占位符 → `$n`、
 * PRAGMA → 对应会话设置），DDL 仅需少量方言调整；store 对外 Promise 接口、handler 与前端不用动
 * （异步驱动下把 store 内的事务回调改为 async/await，并由新适配器提供异步事务即可）。
 */

export const SCHEMA_VERSION = 1

/** meta 表用于记录 schema 版本与一次性迁移标记（key_name 避开保留字 key） */
export const CREATE_META_SQL =
  'CREATE TABLE IF NOT EXISTS meta (key_name VARCHAR(64) PRIMARY KEY, value TEXT NOT NULL)'

export const MIGRATIONS = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(32) PRIMARY KEY,
        name VARCHAR(64) NOT NULL,
        name_key VARCHAR(64) NOT NULL UNIQUE,
        created_at VARCHAR(40) NOT NULL,
        salt VARCHAR(64),
        pass_hash VARCHAR(256)
      )`,
      `CREATE TABLE IF NOT EXISTS user_state (
        user_id VARCHAR(32) PRIMARY KEY,
        best_json TEXT NOT NULL,
        settings_json TEXT NOT NULL,
        favorites_json TEXT NOT NULL,
        memory_json TEXT NOT NULL,
        updated_at VARCHAR(40) NOT NULL,
        CONSTRAINT fk_user_state_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        token VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(32) NOT NULL,
        created_at VARCHAR(40) NOT NULL,
        expires_at VARCHAR(40) NOT NULL,
        CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      'CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)',
      'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at)',
    ],
  },
]
