#!/usr/bin/env node
/**
 * 生产入口：独立运行的存储 + 静态托管服务（零依赖）。
 *
 *   node server/index.mjs
 *   PORT=5178 DATA_DIR=./server/data DIST_DIR=./dist node server/index.mjs
 *
 * - /api/* → 存储服务（多用户成绩与设置，SQLite 持久化）
 * - 其余   → 托管 dist/ 构建产物（SPA fallback 到 index.html），
 *            文本资源 gzip + ETag/304 + 按资源类型设置 Cache-Control；gzip 结果做有界内存缓存
 */

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { promisify } from 'node:util'
import { createApiHandler, createStore } from './handler.mjs'

const gzipAsync = promisify(zlib.gzip)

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

/** 可压缩的文本静态资源（词库 JSON、JS/CSS/HTML 等） */
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt'])
/** gzip 结果内存缓存上限（条数）：词库共约 9MB gzip，缓存后重复请求无需再压缩 */
const GZ_CACHE_MAX = 48
const gzCache = new Map()

function cacheControlFor(urlPath, file) {
  // 构建产物带内容哈希：长缓存；词库数据可能重建：靠 ETag 重新验证（未变化返回 304）
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable'
  if (urlPath.startsWith('/data/wordbooks/')) return 'public, max-age=0, must-revalidate'
  if (file.endsWith('index.html')) return 'no-cache'
  return 'public, max-age=3600'
}

/** 读取并缓存 gzip 后的文件内容（key 含 size + mtime，文件重建后自动失效） */
async function gzipFor(file, stat) {
  const key = `${file}|${stat.size}|${Math.round(stat.mtimeMs)}`
  const hit = gzCache.get(key)
  if (hit) {
    // 命中后移到尾部，保持 LRU 顺序
    gzCache.delete(key)
    gzCache.set(key, hit)
    return hit
  }
  const raw = await fs.promises.readFile(file)
  const gz = await gzipAsync(raw, { level: 6 })
  if (gzCache.size >= GZ_CACHE_MAX) gzCache.delete(gzCache.keys().next().value)
  gzCache.set(key, gz)
  return gz
}

async function serveStatic(req, res, file, stat, urlPath) {
  const ext = path.extname(file).toLowerCase()
  const etag = `W/"${stat.size}-${Math.round(stat.mtimeMs)}"`
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', cacheControlFor(urlPath, file))
  res.setHeader('Vary', 'Accept-Encoding')

  const inm = req.headers['if-none-match']
  if (inm && String(inm).split(',').some((t) => t.trim() === etag || t.trim() === '*')) {
    res.statusCode = 304
    res.end()
    return
  }

  const acceptGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))
  const useGzip = stat.size > 1024 && COMPRESSIBLE.has(ext) && acceptGzip

  res.statusCode = 200
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')

  if (useGzip) {
    const body = await gzipFor(file, stat)
    res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Content-Length', String(body.length))
    if (req.method === 'HEAD') res.end()
    else res.end(body)
    return
  }

  res.setHeader('Content-Length', String(stat.size))
  if (req.method === 'HEAD') {
    res.end()
    return
  }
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

  let stat
  try {
    stat = await fs.promises.stat(file)
    if (!stat.isFile()) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('404 Not Found')
      return
    }
  } catch {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('404 Not Found')
    return
  }

  try {
    await serveStatic(req, res, file, stat, urlPath)
  } catch (err) {
    console.error('[static] 静态文件读取失败', err)
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('500 Internal Server Error')
    } else {
      res.destroy()
    }
  }
})

server.listen(port, () => {
  console.log('[keyboard-game] server listening on http://localhost:' + port)
  console.log('  data : ' + path.join(dataDir, 'arcade.db') + '  (SQLite · node:sqlite)')
  console.log('  dist : ' + distDir + (fs.existsSync(path.join(distDir, 'index.html')) ? '' : '  (不存在，请先 npm run build)'))
})

// 优雅退出：停止接收新连接 → 关闭 SQLite（让 WAL 正常 checkpoint）→ 退出
let shuttingDown = false
function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true
  console.log('\n[keyboard-game] ' + signal + ' received, shutting down...')
  server.close(() => {
    store.close()
    process.exit(0)
  })
  // 兜底：2 秒内仍有长连接未断开则强制退出（已提交事务不会丢）
  setTimeout(() => {
    store.close()
    process.exit(0)
  }, 2000).unref()
}
process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))