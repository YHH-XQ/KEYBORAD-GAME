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
 *   POST /api/users      { name }       → { user }（同名直接复用，即"输入名字登录"）
 *   GET  /api/users/:id/state           → { best, settings }
 *   PUT  /api/users/:id/best/:mode      { rec } → { best, improved }（服务端 max 合并）
 *   PUT  /api/users/:id/settings        { settings } → { settings }
 */

import { createStore } from './store.mjs'

const BODY_LIMIT = 64 * 1024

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

export function createApiHandler(store) {
  async function route(req, res, url) {
    const p = url.pathname
    const method = req.method || 'GET'
    let m

    if (p === '/api/health' && method === 'GET') {
      return json(res, 200, store.health())
    }

    if (p === '/api/users' && method === 'GET') {
      return json(res, 200, { users: store.listUsers() })
    }

    if (p === '/api/users' && method === 'POST') {
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      if (!store.isValidName(body.name)) {
        return json(res, 400, { error: 'name required (1-' + store.NAME_MAX + ' chars)' })
      }
      const existing = store.findUserByName(body.name)
      if (existing) return json(res, 200, { user: existing })
      return json(res, 201, { user: store.createUser(body.name) })
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/state$/)) && method === 'GET') {
      const state = store.getState(decodeURIComponent(m[1]))
      if (!state) return json(res, 404, { error: 'user not found' })
      return json(res, 200, { best: state.best, settings: state.settings })
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/best\/(word|study|shooting)$/)) && method === 'PUT') {
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = store.mergeBest(decodeURIComponent(m[1]), m[2], body)
      if (!out) return json(res, 404, { error: 'user not found' })
      if (out.badRequest) return json(res, 400, { error: 'invalid record' })
      return json(res, 200, out)
    }

    if ((m = p.match(/^\/api\/users\/([^/]+)\/settings$/)) && method === 'PUT') {
      let body
      try {
        body = await readBody(req)
      } catch {
        return json(res, 400, { error: 'invalid body' })
      }
      const out = store.putSettings(decodeURIComponent(m[1]), body)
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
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