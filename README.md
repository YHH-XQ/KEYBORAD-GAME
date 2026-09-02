# Neon Typing Arcade · 霓虹打字街机

简体中文 | [English](README.en.md)

一个 CRT 霓虹街机风格的打字游戏：键盘就是你的武器。Vue 3 + TypeScript + Vite 实现，前端无任何运行时依赖（音效为 Web Audio 实时合成）；配一个零依赖的本地 Node 存储服务实现多用户与跨浏览器同步。

## 运行

```bash
npm install
npm run dev      # 开发服务器（存储 API 内嵌在 Vite 中间件里）
npm run build    # 类型检查 + 生产构建
npm run preview  # 预览构建产物（同样内嵌存储 API）
npm run server   # 独立运行存储服务，托管 dist/（需先 npm run build）
npm run start    # 构建 + 独立运行，生产部署一条龙
```

- **开发 / 预览**：`vite.config.ts` 中的插件把 `/api/*` 直接挂进 Vite，`npm run dev` 即开即用，无需另起服务。
- **生产**：`npm run start`（或 `npm run build && npm run server`）在 `http://localhost:5178` 同时提供页面与存储 API；可用环境变量 `PORT` / `DATA_DIR` / `DIST_DIR` 调整端口、数据目录与静态目录。

## 多用户与跨浏览器同步

localStorage 天生按浏览器隔离，无法跨浏览器同步。本项目采用**本地 Node 存储服务 + JSON 文件持久化**：

- 进入游戏先在登录页**输入玩家名**（或点选已有玩家），玩家名即档案标识——同一名字在任何浏览器登录都是同一份档案；
- 每个玩家的**最高纪录（单词 / 射击两模式）与设置**统一存放在服务端 `server/data/db.json`，前端读写走 HTTP（`/api/*`），不同浏览器连同一个服务，记录自然同步；
- 成绩提交时**服务端做 max 合并**（分数为主、关卡为次），多浏览器并发提交不会互相覆盖丢分；
- 主页底部显示当前玩家徽章，点击可**切换玩家**；
- 存储服务不可达时**自动降级单机模式**（主页显示「本地模式」），数据退回 localStorage，行为与旧版本一致；服务恢复后重新进入即可同步。

> 说明：同步粒度是「换浏览器登录同一玩家可见同一档案」，不做多标签页的实时推送。

## 玩法

两种模式共用同一套闯关框架：主页选择模式后进入**关卡选择**界面，12 个关卡以网格展示难度参数（配额 / 时限 / 词长），方向键选择、Enter 从所选关直接开局，得分从零累计；也可以直接选第 1 关从零开始。每关先 3 秒倒计时，在时限内完成配额即过关并按剩余时间获得时间奖励，按 Enter 进入下一关；12 级之后难度无尽外推。时间耗尽（射击模式还包括 3 条命耗尽）则整局结束。

- **单词闯关**：大字显示当前单词，逐字母输入，输对一个词配额 +1；下方显示接下来 3 个预览词。
- **射击闯关**（ZType 风）：敌舰携带单词从上方逼近，直接输入任意存活敌舰的首字母即锁定它，输完整词发射激光将其击毁；敌舰抵达底部击杀线会扣一条命，共 3 条命。

## 计分与连击

- 词分 = 词长 × 10，无失误完成有 50% perfect 加成，再乘当前连击倍率
- 连击 5 / 10 / 20 / 35 → 倍率 ×1.5 / ×2 / ×3 / ×4，按错清零
- 过关时间奖励 = 剩余秒数 × 25 × 当前关卡
- 每种模式的最高纪录（分数 / WPM / 准确率 / 关卡）按玩家档案保存在存储服务中

## 存储服务 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康探测（前端用于离线降级） |
| GET | `/api/users` | 玩家列表（登录页展示） |
| POST | `/api/users` `{ name }` | 按名字进入，不存在则创建（同名复用） |
| GET | `/api/users/:id/state` | 拉取玩家档案（两模式最高纪录 + 设置） |
| PUT | `/api/users/:id/best/:mode` `{ rec }` | 提交一局成绩，服务端 max 合并 |
| PUT | `/api/users/:id/settings` `{ settings }` | 覆盖保存设置 |

数据落盘在 `server/data/db.json`（写入采用「临时文件 + 原子重命名」），已加入 `.gitignore`。

## 快捷键

| 按键 | 作用 |
| --- | --- |
| ← / → | 主页选择模式 / 选关页移动光标 |
| ↑ / ↓ | 选关页跨行移动光标 |
| Enter | 主页进入选关 / 选关页开局 / 过关后进入下一关 / 结算页再来一局 |
| Esc | 选关页返回主页 / 游戏中暂停继续 |
| A-Z | 输入字母 |
| 切走标签页 | 自动暂停 |

右下角 ⚙ 设置里可开关音效与屏幕虚拟键盘（随玩家档案同步）。

## 项目结构

```
server/                      # 零依赖本地存储服务（Node 原生 http）
├── store.mjs                # JSON 文件持久化（加载 / 原子写 / 用户与档案管理 / max 合并）
├── handler.mjs              # 共享 API 请求处理器（Vite 中间件与独立服务共用）
├── handler.d.mts            # 供 vite.config.ts 的类型声明
└── index.mjs                # 生产入口：独立运行 + 托管 dist/
src/
├── App.vue                  # 屏幕状态机：boot → login → home → levelSelect → game → result
├── types.ts                 # GameMode / LevelConfig / ModeEngine 等契约
├── services/
│   └── api.ts               # 存储 API 客户端（/api/*）
├── data/
│   ├── levels.ts            # 12 级难度表 + 无尽外推
│   └── words.ts             # 2800+ 英文词库（6 档长度分级）
├── composables/
│   ├── engineBase.ts        # 两模式共享的关卡流程基座（倒计时/计时/计分/结算）
│   ├── useWordMode.ts       # 单词模式引擎
│   ├── useShootingMode.ts   # 射击模式引擎（非响应式位置 + DOM 直写）
│   ├── useAuth.ts           # 多用户会话：登录 / 记住玩家 / 离线降级
│   ├── useAudio.ts          # Web Audio 合成音效
│   ├── useGameLoop.ts       # requestAnimationFrame 循环
│   ├── useScore.ts          # 词分/倍率/时间奖励
│   ├── useTyping.ts         # WPM / 准确率统计
│   └── useScores / useSettings / useStorage  # 内存态 + 服务端同步 + 本地缓存兜底
└── components/              # HUD、竞技场、敌舰、遮罩、登录页、选关页、虚拟键盘等展示组件
```
