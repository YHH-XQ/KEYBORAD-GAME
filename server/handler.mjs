/**
 * API 请求处理器（零依赖，双用途）：
 * - 开发/预览：由 vite.config.ts 作为中间件挂进 Vite dev server
 * - 生产：由 server/index.mjs 挂进独立 http server
 *
 * 处理 /api/* 并返回 true；其余请求返回 false 交给下游（静态资源/next）。
 *
 * 路由：
 *   GET  /api/health                    → { ok, users }
 *   GET  /api/users                     → { users }
 *   POST /api/users      { name, password } → { user, token, expiresAt }（登录 / 注册，同名需口令）
 *   POST /api/auth/logout (Bearer)          → { ok }（退出登录，吊销当前会话）
 *   GET  /api/users/:id/state           → { best, settings, favorites, memory }
 *   PUT  /api/users/:id/best/:mode      { rec } → { best, improved }（服务端 max 合并）
 *   PUT  /api/users/:id/settings        { settings } → { settings }
 *   PUT  /api/users/:id/favorites       { favorites } → { favorites }（全量替换）
 *   PUT  /api/users/:id/memory          { memory } → { memory }（全量替换）
 *
 * 鉴权：除 health / 玩家列表 / 登录 / 退出外，`/api/users/:id/*` 均需
 * `Authorization: Bearer <token>`，且会话所属用户必须等于 :id，否则 401。
 */

import { createStore } from './store.mjs'

// 收藏 / 记忆为全量推送，数据量可达数百 KB，上限放宽到 2 MB
const BODY_LIMIT = 2 * 1024 * 1024

function json(res, code, data) {
  const body = JSON.stringify(data)
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > BODY_LIMIT) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    req.on('error', reject)
  })
}

/** 解析 `Authorization: Bearer <64位十六进制 token>` */
function readBearer(req) {
  const h = req.headers?.authorization
  if (typeof h !== 'string') return ''
  const m = /^Bearer\s+([0-9a-fA-F]{64})$/.exec(h.trim())
  return m ? m[1].toLowerCase() : ''
}

export function createApiHandler(store) {
  /** 校验当前请求对该 userId 的访问权；未通过时直接写 401 并返回 false */
  async function authorize(req, res, userId) {
    const token = readBearer(req)
    const session = token ? await store.verifySession(token) : null
    if (!session || session.userId !== userId) {
      json(res, 401, { error: 'unauthorized' })
      return false
    }
    return true
  }

  async function route(req, res, url) {
    const p = url.pathname
    const method = req.method || 'GET'
    let m

    if (p === '/api/health' && method === 'GET') {
      return json(res, 200, await store.health())
    }

    if (p === '/api/users' && method === 'GET') {
      return json(res, 200, { users: await store.listUsers() })
    }

    // 登录 / 首次注册：玩家名 + 口令；同名档案必须口令正确，否则 401
    if (p === '/api/users' && method === 'POST') {
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = await store.authenticate(body?.name, body?.password)
      if (out.error === 'invalid_name') {
        return json(res, 400, { error: 'name required (1-' + store.NAME_MAX + ' chars)' })
      }
      if (out.error === 'invalid_password') {
        return json(res, 400, {
          error: 'password required (' + store.PASS_MIN + '-' + store.PASS_MAX + ' chars)',
        })
      }
      if (out.error === 'wrong_password') {
        return json(res, 401, { error: 'wrong password' })
      }
      return json(res, out.created ? 201 : 200, {
        user: out.user,
        token: out.token,
        expiresAt: out.expiresAt,
      })
    }

    // 退出登录：吊销当前 token
    if (p === '/api/auth/logout' && method === 'POST') {
      const token = readBearer(req)
      if (!token || !(await store.revokeSession(token))) {
        return json(res, 401, { error: 'unauthorized' })
      }
      return json(res, 200, { ok: true })
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/state$/)) && method === 'GET') {
      const id = decodeURIComponent(m[1])
      if (!(await authorize(req, res, id))) return
      const state = await store.getState(id)
      if (!state) return json(res, 404, { error: 'user not found' })
      return json(res, 200, {
        best: state.best,
        settings: state.settings,
        favorites: state.favorites,
        memory: state.memory,
      })
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/best\/(word|study|meaning|shooting)$/)) && method === 'PUT') {
      const id = decodeURIComponent(m[1])
      if (!(await authorize(req, res, id))) return
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = await store.mergeBest(id, m[2], body)
      if (!out) return json(res, 404, { error: 'user not found' })
      if (out.badRequest) return json(res, 400, { error: 'invalid record' })
      return json(res, 200, out)
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/favorites$/)) && method === 'PUT') {
      const id = decodeURIComponent(m[1])
      if (!(await authorize(req, res, id))) return
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = await store.putFavorites(id, body?.favorites)
      if (!out) return json(res, 404, { error: 'user not found' })
      if (out.badRequest) return json(res, 400, { error: 'invalid favorites' })
      return json(res, 200, out)
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/memory$/)) && method === 'PUT') {
      const id = decodeURIComponent(m[1])
      if (!(await authorize(req, res, id))) return
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = await store.putMemory(id, body?.memory)
      if (!out) return json(res, 404, { error: 'user not found' })
      if (out.badRequest) return json(res, 400, { error: 'invalid memory' })
      return json(res, 200, out)
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/settings$/)) && method === 'PUT') {
      const id = decodeURIComponent(m[1])
      if (!(await authorize(req, res, id))) return
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = await store.putSettings(id, body)
      if (!out) return json(res, 404, { error: 'user not found' })
      if (out.badRequest) return json(res, 400, { error: 'invalid settings' })
      return json(res, 200, out)
    }

    return json(res, 404, { error: 'not found' })
  }

  return async function handleApi(req, res) {
    const url = new URL(req.url || '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/')) return false

    // 允许前端 dev server 与独立存储服务分开部署时跨端口直连
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return true
    }

    try {
      await route(req, res, url)
    } catch (err) {
      console.error('[api]', req.method, req.url, err)
      if (!res.writableEnded) json(res, 500, { error: 'internal error' })
    }
    return true
  }
}

export { createStore }
