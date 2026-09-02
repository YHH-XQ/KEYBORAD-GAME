#!/usr/bin/env node
/**
 * 生产入口：独立运行的存储 + 静态托管服务（零依赖）。
 *
 *   node server/index.mjs
 *   PORT=5178 DATA_DIR=./server/data DIST_DIR=./dist node server/index.mjs
 *
 * - /api/* → 存储服务（多用户成绩与设置，JSON 文件持久化）
 * - 其余   → 托管 dist/ 构建产物（SPA fallback 到 index.html）
 */

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createApiHandler, createStore } from './handler.mjs'

const root = process.cwd()
const port = Number(process.env.PORT || 5178)
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, 'server', 'data')
const distDir = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : path.join(root, 'dist')

const store = createStore(dataDir)
const handleApi = createApiHandler(store)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

function serveFile(res, file) {
  res.statusCode = 200
  res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream')
  fs.createReadStream(file).pipe(res)
}

const server = http.createServer(async (req, res) => {
  if (await handleApi(req, res)) return

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.end()
    return
  }

  let urlPath
  try {
    urlPath = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname)
  } catch {
    res.statusCode = 400
    res.end()
    return
  }

  let file = path.normalize(path.join(distDir, urlPath))
  if (!file.startsWith(distDir + path.sep) && file !== distDir) {
    res.statusCode = 403
    res.end()
    return
  }
  if (!urlPath.includes('.') || urlPath.endsWith('/')) {
    file = path.join(distDir, 'index.html') // SPA fallback
  }

  try {
    const stat = fs.statSync(file)
    if (!stat.isFile()) throw new Error('not a file')
    serveFile(res, file)
  } catch {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('404 Not Found')
  }
})

server.listen(port, () => {
  console.log('[keyboard-game] server listening on http://localhost:' + port)
  console.log('  data : ' + path.join(dataDir, 'db.json'))
  console.log('  dist : ' + distDir + (fs.existsSync(path.join(distDir, 'index.html')) ? '' : '  (不存在，请先 npm run build)'))
})