import { defineConfig, type Connect, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * 本地存储服务：开发 / 预览时把 /api/* 直接挂进 Vite，
 * 与生产环境 `node server/index.mjs` 共用同一套 handler。
 */
function arcadeServerPlugin(): Plugin {
  type ApiHandler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<boolean>
  let handlerPromise: Promise<ApiHandler> | null = null

  function getHandler(): Promise<ApiHandler> {
    if (!handlerPromise) {
      handlerPromise = import('./server/handler.mjs').then((m) =>
        m.createApiHandler(m.createStore('server/data')),
      )
    }
    return handlerPromise
  }

  function attach(server: { middlewares: Connect.Server }) {
    server.middlewares.use((req, res, next) => {
      getHandler()
        .then((handle) => handle(req, res))
        .then((handled) => {
          if (!handled) next()
        })
        .catch((err) => {
          console.error('[arcade-server]', err)
          res.statusCode = 500
          res.end('storage error')
        })
    })
  }

  return {
    name: 'keyboard-game-arcade-server',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), arcadeServerPlugin()],
  // host: 局域网设备可直接访问（手机/其他电脑连同一 Wi-Fi 即可玩）
  // port + strictPort: 固定 5173，端口被占时报错退出而不是漂移
  server: { host: true, port: 5173, strictPort: true },
  preview: { host: true, port: 5173, strictPort: true },
})
