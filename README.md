# Neon Typing Arcade · 霓虹打字街机

简体中文 | [English](README.en.md)

一个 CRT 霓虹街机风格的打字游戏：键盘就是你的武器。Vue 3 + TypeScript + Vite 实现，前端无任何运行时依赖（音效为 Web Audio 实时合成）；配一个零第三方依赖的本地 Node 存储服务（Node 内置 `node:sqlite` 持久化）实现多用户与跨浏览器同步。

> 运行环境要求：**Node ≥ 22.5**（推荐 22.13+ 或 Node 24 LTS 以使用免 flag 的 `node:sqlite`；22.x 首次加载会打印一条 `ExperimentalWarning`，可用 `--disable-warning=ExperimentalWarning` 关闭）。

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

localStorage 天生按浏览器隔离，无法跨浏览器同步。本项目采用**本地 Node 存储服务 + SQLite（`node:sqlite`）持久化**：

- 进入游戏先在登录页**输入玩家名 + 口令**（或点选已有玩家后输入口令），玩家名即档案标识——同一名字 + 口令在任何浏览器登录都是同一份档案；
- **口令保护**：首次使用某个玩家名会创建档案并设定口令（4–64 位）；同名已有档案必须口令正确才能进入，口令错误返回 401。口令以 **scrypt + 每用户随机盐**哈希存储在服务端 `server/data/arcade.db`，明文不落盘，任何接口都不返回盐或哈希；
- **会话（7 天）**：登录成功签发随机 token，记录在服务端会话表（`arcade.db` 的 `sessions` 表），有效期 **7 天**，过期自动清理；浏览器记住 `{ id, name, token, expiresAt }`，7 天内重开自动恢复登录；
- **接口鉴权**：`/api/users/:id/*` 的读写请求都必须携带 `Authorization: Bearer <token>`，且 token 所属用户必须与 `:id` 一致，否则 401；
- **退出 / 切换玩家**：主页玩家徽章点击切换会调用 `/api/auth/logout` 立即吊销当前 token 并回到登录页；
- 每个玩家的**最高纪录（四模式）、设置、收藏单词与艾宾浩斯记忆进度**统一存放在服务端 SQLite 数据库 `server/data/arcade.db`，前端读写走 HTTP（`/api/*`），不同浏览器连同一个服务，记录自然同步；
- 成绩提交时**服务端做 max 合并**（分数为主、关卡为次），多浏览器并发提交不会互相覆盖丢分；
- 主页底部显示当前玩家徽章，点击可**切换玩家**；
- 存储服务不可达时**自动降级单机模式**（主页显示「本地模式」），数据退回 localStorage，行为与旧版本一致；服务恢复后重新进入即可同步。

> 说明：同步粒度是「换浏览器登录同一玩家可见同一档案」，不做多标签页的实时推送。
>
> 旧版本**仅有玩家名、没有口令**的历史档案（如旧数据中的玩家）：首次带口令登录时自动绑定该口令完成迁移，之后同样受口令保护。
>
> **从旧版 `db.json` 自动迁移**：首次启动若发现 `server/data/db.json` 且数据库尚未导入过，会在一个事务内把用户、档案与会话全部导入 `arcade.db`，成功后把 `db.json` 改名为 `db.json.migrated-<时间戳>` 备份；`db.json` 损坏或结构异常时直接报错中止启动、不改动原文件。
>
> 安全边界：当前前后端走 HTTP（含局域网），口令与 token 在链路上未加密，仅适合本地/局域网休闲使用，请勿复用重要账号密码；服务端暂无登录限流与找回口令功能。

## 玩法

四种模式共用同一套闯关框架：主页选择模式后进入**关卡选择**界面（背单词则先选玩法与流程），12 个关卡以网格展示难度参数（配额 / 时限 / 词长），方向键选择、Enter 从所选关直接开局，得分从零累计；也可以直接选第 1 关从零开始。每关先 3 秒倒计时，在时限内完成配额即过关并按剩余时间获得时间奖励，按 Enter 进入下一关；12 级之后难度无尽外推。时间耗尽（射击模式还包括 3 条命耗尽）则整局结束。

- **单词闯关**：大字显示当前单词，逐字母输入，输对一个词配额 +1；当前词下方显示中文释义，下方显示接下来 3 个预览词。
- **背单词**：任意词库专项训练，见下节。
- **英译中**：屏幕显示英文单词，给出 4 个中文释义选项（1 个正确 + 3 个随机干扰项），按 `1-4` 或点击选择；答对得词分并累计连击；答错清连击、记入错词，停留在当前题并暂停读秒，自动展开例句和正确释义，按 `Enter` 或点击确认后才进入下一题并恢复读秒；独立最高纪录 `best.meaning`，复用四选一竞技场与记忆曲线更新。
- **射击闯关**（ZType 风）：敌舰携带单词从上方逼近，直接输入任意存活敌舰的首字母即锁定它，输完整词发射激光将其击毁；锁定目标时击杀线上方会显示它的中文释义。敌舰抵达底部击杀线会扣一条命，共 3 条命。

## 背单词模块

三种玩法 × 两种流程自由组合：

| 玩法 | 规则 |
| --- | --- |
| **默写** | 只显示中文释义（和短语例句），凭记忆拼写单词。首字母默认提示，连错 2 次自动多亮一个字母；虚拟键盘不提示下一键，防止照抄 |
| **抄写** | 单词 + 释义同时显示，照着输入一遍，轻松加深印象 |
| **选择** | 看单词，从 4 个中文释义中选出正确的（按 1-4 键或点击）；答对进配额，答错清连击并换新题 |

| 流程 | 规则 |
| --- | --- |
| **闯关** | 与另两模式一致：选关 / 限时 / 配额 / 计分连击 / 时间奖励 / 最高纪录（`best.study`，三玩法共用） |
| **自由练习** | 无时限无计分，循环出词逐个背，记录本局完成数与错词，不产生纪录 |

过关面板会列出本局**错词回顾**（单词 + 释义）；词卡上的**短语例句默认收起**（直接显示会泄露默写答案），点「看例句」按钮揭示、再点收起，切到下一个词/题自动收起，例句展示该词的真实用法（取自当前词库的短语数据）。

## 收藏与艾宾浩斯记忆

**收藏**：四种模式中当前单词旁都有「☆ 收藏」按钮（射击模式在锁定目标释义旁）。收藏以玩家档案保存并跨浏览器同步；主页右下角「★ 收藏」打开收藏与记忆面板，可查看释义、记忆等级并取消收藏。

**词库切换**：选关页、背单词选玩法页、自由练习顶栏都有「词库」选择器，可在 **初中 / 高中 / CET4 / CET6 / 考研 / 雅思 / 托福 / SAT / GRE / GMAT / 商务英语** 11 本词库之间切换（默认 CET6，选择结果保存在本机 localStorage；选关/选玩法页为横向标签，自由练习顶栏为紧凑下拉）。每本都是该考试的**全量词表**，不做跨词库差集（例如选「托福」得到完整托福词表，其中同时属于 CET4/CET6/雅思等的词仍保留）。切换只影响后续出题；进行中的一局不会中途换库，自由练习会在切库后重新开始。收藏与艾宾浩斯记忆按单词全局共享，不按词库隔离。

**词源切换**：选关页、背单词选玩法页、自由练习顶栏都可切换出题词源，全局记住选择：

| 词源 | 说明 |
| --- | --- |
| 全库 | 当前词库全部单词（默认） |
| 我的收藏 | 收藏过、且属于当前词库的单词 |
| 待复习 | 艾宾浩斯记忆已到期、且属于当前词库的单词 |

当前关卡词长范围内没有匹配词时自动回退到当前词库全库，保证不会无词可出；切换词库后若「收藏 / 待复习」没有当前词库的词，也会自动回退全库。

**艾宾浩斯调度**：每次背单词/单词闯关完成一个词都会更新记忆条目——无失误或选择题答对则推进一级，答错（含默写有失误）回到第一级并 5 分钟后重学。复习间隔依次为 **5 分钟 → 30 分钟 → 12 小时 → 1 天 → 2 天 → 4 天 → 7 天 → 15 天 → 30 天 → 60 天**。主页背单词卡片与选玩法页会显示待复习词数，配合「待复习」词源即可按记忆曲线复习。

## 多词库与数据管线

游戏内置 11 个词库（构建产物为 `public/data/wordbooks/<id>.json` 与 `<id>.phrases.json`，运行时按需加载、不再打进主 bundle）：

| id | 词库 | 来源 | 词表词数 | 3–10 字母可出题 | 有音标 | 有短语 |
| --- | --- | --- | --- | --- | --- | --- |
| `junior` | 初中英语 | BNC/COCA `examType` 含「初中」 | 5,202 | 4,984 | 4,712 (90.6%) | 5,196 |
| `senior` | 高中英语 | BNC/COCA `examType` 含「高中」 | 10,084 | 9,294 | 8,918 (88.4%) | 10,079 |
| `cet4` | CET4 四级 | BNC/COCA `examType` 含「CET4」 | 14,447 | 12,793 | 12,510 (86.6%) | 14,389 |
| `cet6` | CET6 六级（默认） | 根目录 `CET6.json`（现有精编词库）+ BNC/COCA 补充例句 | 3,990 | 3,543 | 3,964 (99.3%) | 3,940 |
| `kaoyan` | 考研英语 | BNC/COCA `examType` 含「考研」 | 14,466 | 13,322 | 12,405 (85.8%) | 14,429 |
| `ielts` | 雅思 IELTS | BNC/COCA `examType` 含「IELTS」 | 11,013 | 9,247 | 9,130 (82.9%) | 10,911 |
| `toefl` | 托福 TOEFL | BNC/COCA `examType` 含「TOEFL」 | 10,568 | 9,301 | 8,541 (80.8%) | 10,471 |
| `sat` | SAT | BNC/COCA `examType` 含「SAT」 | 9,348 | 7,713 | 7,035 (75.3%) | 9,137 |
| `gre` | GRE | BNC/COCA `examType` 含「GRE」 | 20,256 | 16,181 | 15,409 (76.1%) | 19,734 |
| `gmat` | GMAT | BNC/COCA `examType` 含「GMAT」 | 6,973 | 5,600 | 5,586 (80.1%) | 6,911 |
| `business` | 商务英语 | BNC/COCA `examType` 含「商务英语」 | 6,771 | 5,733 | 5,679 (83.9%) | 6,714 |

每本均为该标签下的**全量词表**，不剔除与其他词库重叠的词（各考试标签本身高度重叠，例如雅思/托福与其余词库重叠 70%–77%）。BNC/COCA 词库源位于 `../LocalStore/BNC_COCA_EN2CN-main/data`（每词一个 JSON，`examType` 标记考试类型；可用 `BNC_DIR` 覆盖）；其 CET6 标签范围过宽（18,637 词，含大量基础词与屈折形式）暂未纳入，保留现有精编 CET6 为默认词库，后续可再评估是否以扩展词库形式加入。

```bash
node scripts/build-phonetics.mjs   # 仅需重生成 CET6 音标侧车时：从 scripts/data/ecdict.csv 抽取（需先下载）
npm run build:wordbooks            # 重新生成全部词库数据 + 生成 src/data/wordbooks.ts 清单
```

- `scripts/build-wordbooks.mjs`：读取根目录 `CET6.json`（`cet6`）与 BNC 数据（按 `examType` 归类 `junior` / `senior` / `cet4` / `kaoyan` / `ielts` / `toefl` / `sat` / `gre` / `gmat` / `business`），清洗后写出 `public/data/wordbooks/<id>.json`（`[[word, meaning, phonetic], ...]`）、`<id>.phrases.json`（`{ word: [[phrase, translation], ...] }`，每词最多 2 条）与 `src/data/wordbooks.ts`（生成物，请勿手改）；
- **CET6 例句补充**：CET6 原有 `phrases` 优先保留（按小写短语 + 释义去重后最多 2 条）；对例证不足 2 条的 1,631 个 CET6 词，读取 BNC/COCA 对应词 JSON 的 `sentences`，过滤过长与残缺机翻后优先选含该词根的较短双语例句补足，无合格句子时用多词 `phrs` 兜底；共补充 1,570 词（2,589 条双语例句 + 10 条短语），有例句的 CET6 词从 2,911 → **3,940**（3,929 词 2 条、11 词 1 条），剩余 50 词因 BNC 无对应文件或无合适例句保持无例句（如 aspirational、bridegroom 等派生 / 组合 / 文化词）。只补例句，不改动词表、释义与音标；
- 清洗规则：`word` 小写纯 `a-z`、按词去重、必须有释义；释义合并各义项（BNC 剥离「人名」类噪声义项）并截断至 160 字；音标 cet6 取 `scripts/data/ecdict-phonetics.json`（ECDICT 侧车，命中 3,964/3,990），BNC 取 `usPhone` 优先、其次 `ukPhone`；
- 3–10 字母之外的词保留在词表中作四选一干扰项，但关卡目标词只从 3–10 字母范围取（各词库 3–10 字母池均远超关卡配额）；
- `src/data/words.ts` 维护当前激活词库的分桶 / 释义索引 / 音标索引 / 词集合；`src/composables/useWordbook.ts` 负责切换、缓存与 localStorage 持久化；`src/services/phrases.ts` 按当前词库加载短语数据（加载失败静默降级）。

**词库性能与缓存**：
- 生产静态服务 `server/index.mjs` 对文本资源（词库 JSON / 短语 JSON / JS / CSS / HTML / SVG / TXT，>1KB 且客户端支持 gzip）做 gzip 压缩，并按 `路径 + size + mtime` 缓存压缩结果（LRU 48 条）；同时发送 `ETag` 与 `Vary: Accept-Encoding`，`If-None-Match` 命中返回 304。缓存头：`/assets/*` 为 `public, max-age=31536000, immutable`；`/data/wordbooks/*` 为 `public, max-age=0, must-revalidate`（靠 ETag 重新验证）；`index.html` 与 SPA fallback 为 `no-cache`；其余静态文件 `max-age=3600`。
- 客户端运行时词库缓存为 LRU，最多保留最近 **4 本**（当前激活词库必保留）；短语例句缓存最多保留最近 **2 本**，避免切遍所有词库后常驻内存过大；切回被淘汰词库时重新按需加载（HTTP 缓存 + ETag 仍可复用）。
- 启动流程：`App.vue` 先 `bootArcade()` 并立即进入登录 / 主页，当前词库在后台预热；点击进入选关 / 选玩法时若词库尚未就绪则在启动屏等待，失败可重试，不再让首屏等待大词库下载。
- 词库数据与释义内容保持现状（不进一步缩减释义截断长度）；CET6 短语/例句文件因补充双语例句由约 263KB 增至 548KB（gzip 约 256KB），仍为本地小文件量级。

IPA 展示位置：单词模式词卡、收藏面板直接显示；背单词模式（默写 / 抄写 / 选择）有例句时随例句区一起显示，无例句时点「看音标」按钮揭示（默写模式默认不展示，避免泄露答案）。

## 计分与连击

- 词分 = 词长 × 10，无失误完成有 50% perfect 加成，再乘当前连击倍率
- 连击 5 / 10 / 20 / 35 → 倍率 ×1.5 / ×2 / ×3 / ×4，按错清零
- 过关时间奖励 = 剩余秒数 × 25 × 当前关卡
- 每种模式的最高纪录（分数 / WPM / 准确率 / 关卡）按玩家档案保存在存储服务中（背单词三玩法共用 `best.study`，英译中单独记 `best.meaning`）

## 存储服务 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康探测（前端用于离线降级） |
| GET | `/api/users` | 玩家列表（仅 id / name / createdAt，登录页展示） |
| POST | `/api/users` `{ name, password }` | 登录 / 首次注册：名字不存在则创建并设定口令；同名口令正确复用档案，口令错误返回 401；返回 `{ user, token, expiresAt }` |
| POST | `/api/auth/logout`（Bearer） | 退出登录，吊销当前 token |
| GET | `/api/users/:id/state`（Bearer） | 拉取玩家档案（四模式最高纪录 + 设置 + 收藏 + 记忆） |
| PUT | `/api/users/:id/best/:mode` `{ rec }`（Bearer） | 提交一局成绩，服务端 max 合并（`:mode` ∈ `word` / `study` / `meaning` / `shooting`） |
| PUT | `/api/users/:id/settings` `{ settings }`（Bearer） | 覆盖保存设置 |
| PUT | `/api/users/:id/favorites` `{ favorites }`（Bearer） | 全量保存收藏（服务端清洗去重、限量 3000） |
| PUT | `/api/users/:id/memory` `{ memory }`（Bearer） | 全量保存艾宾浩斯记忆进度（去重、限量 4000） |

鉴权头：`Authorization: Bearer <token>`；token 为 64 位十六进制随机串，有效期 7 天，过期或已吊销返回 401。

数据落盘在 `server/data/arcade.db`（Node 内置 `node:sqlite`，WAL 模式 + 显式事务；运行期还会出现 `arcade.db-wal` / `arcade.db-shm` 边车文件），整个 `server/data/` 目录已加入 `.gitignore`。备份请连同边车文件一起复制，或停服后复制（`server/index.mjs` 在 `SIGINT`/`SIGTERM` 时会先关闭数据库完成 WAL checkpoint）。

## 移动端适配

手机/平板与电脑连同一 Wi-Fi 即可游玩：开发环境访问 `http://<局域网IP>:5173`（`vite.config.ts` 已开启 `host: true`），生产环境为 `http://<局域网IP>:5178`。

### 断点与尺寸策略

高度统一使用 `100dvh`，并通过 `env(safe-area-inset-*)` 处理刘海与 Home indicator（`index.html` 已设置 `viewport-fit=cover`）。响应式规则：

| 条件 | 用途 |
| --- | --- |
| `max-width: 800px` | 选关网格 6 → 3 列，隐藏物理键盘提示 |
| `max-width: 600px` | 手机竖屏：页边距、字号、HUD、虚拟键盘、主页移动顶栏 |
| `max-width: 400px` | 小屏：选关 3 → 2 列；四选一选项改单列 |
| `max-height: 560px` | 横屏 / 矮屏：压缩 HUD 与页头，整屏页改为顶部对齐滚动 |
| `orientation: landscape` + `max-height: 560px` | 游戏内舞台与虚拟键盘左右分栏（键盘约 360px），避免竖排把舞台压到约 110px |
| `pointer: coarse` / `hover: none` | 触屏行为：隐藏「按 ENTER」提示、四选一提示改为「点击选项作答」、禁用 sticky hover |
| `prefers-reduced-motion: reduce` | 关闭星空、脉冲等装饰性动画 |

### 各屏适配

- **主页**：≤600px 顶部出现操作栏（收藏 / 玩家 / 设置），卡片纵排并可滚动；横屏改为三卡横排精简版。
- **选关 / 背单词选玩法**：左上角提供「← 返回主页」按钮（等价于 ESC）；手机改为顶部对齐滚动，避免居中 `overflow` 把页头裁在滚动原点之前。
- **游戏内**：HUD 紧凑化；舞台右上角放 ⏸ 暂停与 ✕ 退出（44px 触控热区）；四选一玩法不再显示字母虚拟键盘。
- **浮层**：过关结算、暂停层、倒计时都可滚动/自适应高度，「点击继续」在小屏与横屏始终可达。
- **竞技场**：内容超出舞台时可滚动；单词、题面、默写字母槽均按词长缩放，18 字母长词保持单行；射击模式敌舰单词单行显示并按词长约束在舞台内。
- **结果页 / 登录页 / 设置 / 收藏面板**：整页或弹层可滚动；登录页触屏不自动聚焦，输入框移动端 16px 防止 iOS 聚焦缩放；收藏面板使用 `88dvh` 且列表内部滚动。
- **虚拟键盘**：键宽按「视口 - 页边距 - 键盘内边距」精确计算，不再横向裁切；移除底部死区并接入安全区；触屏用 `pointerdown` 即时派发，读屏双击激活时走 `click`。

### 触控操作与桌面差异

| 操作 | 桌面 | 手机 |
| --- | --- | --- |
| 输入 | 物理键盘 | 屏幕虚拟键盘（设置里可关闭，关闭后需外接键盘） |
| 暂停 | `Esc` | 舞台右上角 ⏸ |
| 过关继续 | `Enter` 或按钮 | 点击「继续」按钮 |
| 返回主页 | `Esc` | 选关/选玩法页左上角按钮；游戏内 ✕ 退出 |
| 四选一作答 | `1-4` 或点击 | 点击选项 |

### 验证尺寸

- `390×844` 主流竖屏、`360×640` 小屏、`844×390` 横屏。
- 检查每个屏幕 `document.scrollingElement.scrollWidth <= window.innerWidth`，并确认返回、暂停、过关继续、收藏按钮均可达。

### 已知限制

- 旋转瞬间敌舰与激光沿用旧坐标，下一次 `ResizeObserver` 同步后回到正确位置。
- 不强制横屏、不提供 PWA 离线缓存。

## 快捷键

| 按键 | 作用 |
| --- | --- |
| ← / → | 主页选择模式 / 背单词选玩法 / 选关页移动光标 |
| ↑ / ↓ | 背单词选流程 / 选关页跨行移动光标 |
| 1-4 | 背单词·选择题作答 |
| 1 / 2 / 3 | 选关页 / 背单词选玩法页切换词源（全库 / 收藏 / 待复习） |
| Enter | 主页进入选关 / 背单词确认进入 / 选关页开局 / 过关后进入下一关 / 结算页再来一局 / 背单词游戏中收藏 / 取消收藏当前单词 |
| Space | 背单词游戏中展开例句（无例句时展开音标） |
| Esc | 选关页返回主页 / 游戏中暂停继续 / 自由练习退出 |
| A-Z | 输入字母 |
| 切走标签页 | 自动暂停 |

右下角 ⚙ 设置里可开关音效与屏幕虚拟键盘（随玩家档案同步）。

## 项目结构

```
scripts/
├── build-phonetics.mjs       # ECDICT CSV → ecdict-phonetics.json（CET6 音标侧车，需先下载 ecdict.csv）
├── build-wordbooks.mjs       # 多词库构建：CET6.json + BNC/COCA → public/data/wordbooks/* + 词库清单
└── data/ecdict-phonetics.json # 生成物：word → phonetic（ecdict.csv 本地下载，不入库）
server/                      # 本地存储服务（Node 原生 http + 内置 node:sqlite）
├── store.mjs                # 业务层：口令哈希 / 会话签发 / 档案清洗与 max 合并（对外 async）
├── db/
│   ├── schema.mjs           # 可移植 SQL 表结构 + 版本化迁移（便于将来换 PostgreSQL / MySQL）
│   └── sqlite.mjs           # SQLite 适配器：连接 / PRAGMA / 建表迁移 / 旧 db.json 导入 / SQL 读写
├── handler.mjs              # 共享 API 请求处理器（Vite 中间件与独立服务共用）
├── handler.d.mts            # 供 vite.config.ts 的类型声明
└── index.mjs                # 生产入口：独立运行 + 托管 dist/（gzip/ETag/缓存头）+ 优雅关闭（checkpoint 后退出）
public/
└── data/
    ├── CET6.json             # 原始 CET6 源数据（仅构建脚本读取；运行时不直接加载）
    └── wordbooks/            # 生成物：<id>.json 精简词表 + <id>.phrases.json 短语（11 本：junior/senior/cet4/cet6/kaoyan/ielts/toefl/sat/gre/gmat/business）
src/
├── App.vue                  # 屏幕状态机：boot → login → home → studySelect/levelSelect → game/freeStudy → result
├── types.ts                 # GameMode / StudyStyle / LevelConfig / ModeEngine 等契约
├── services/
│   ├── api.ts               # 存储 API 客户端（/api/*）
│   └── phrases.ts           # 短语例句按需加载（按当前词库加载 <id>.phrases.json）
├── data/
│   ├── wordbooks.ts         # 生成物：词库清单（id / 名称 / 词数 / 3–10 字母可出题数）
│   ├── levels.ts            # 12 级难度表 + 无尽外推
│   └── words.ts             # 取词逻辑（加载并激活词库 + 按词长分桶 + 词源池 + recent 去重 + meaningOf/phoneticOf）
├── composables/
│   ├── engineBase.ts        # 四模式共享的关卡流程基座（倒计时/计时/计分/结算）
│   ├── useWordMode.ts       # 单词模式引擎
│   ├── useStudyMode.ts      # 背单词闯关引擎（默写 / 抄写 / 选择；选择引擎亦用于独立「英译中」模式）
│   ├── useStudyFree.ts      # 背单词自由练习引擎
│   ├── useShootingMode.ts   # 射击模式引擎（非响应式位置 + DOM 直写）
│   ├── useAuth.ts           # 多用户会话：口令登录 / token 记住与过期 / 退出吊销 / 离线降级
│   ├── useAudio.ts          # Web Audio 合成音效
│   ├── useGameLoop.ts       # requestAnimationFrame 循环
│   ├── useScore.ts          # 词分/倍率/时间奖励
│   ├── useTyping.ts         # WPM / 准确率统计
│   ├── useFavorites.ts      # 收藏词：本地缓存 + 服务端同步 + 词池
│   ├── useMemory.ts         # 艾宾浩斯记忆调度（到期计算 / 间隔推进）
│   ├── useWordSource.ts     # 全局出题词源（当前词库全库 / 收藏 / 待复习）
│   ├── useWordbook.ts       # 多词库切换状态：异步加载 / 缓存 / 失败回退 / localStorage 持久化
│   └── useScores / useSettings / useStorage  # 内存态 + 服务端同步 + 本地缓存兜底
└── components/              # HUD、竞技场、敌舰、背单词（词卡/选择题/选玩法/自由练习）、词库/词源选择器、收藏与记忆面板、遮罩、登录页、选关页、虚拟键盘等展示组件（含移动端响应式布局）
```
