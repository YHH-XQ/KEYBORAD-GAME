# 部署到 Ubuntu 服务器（Neon Typing Arcade）

项目是「一个 Node 进程同时托管前端页面 + `/api/*` 存储接口」的结构，运行时**零第三方依赖**，数据落在一个 SQLite 文件里，部署很简单：

```
浏览器 ──▶ Nginx (80/443, HTTPS) ──▶ node server/index.mjs (127.0.0.1:5178)
                                          ├─ 静态文件  dist/
                                          └─ 接口 /api/*  ──▶  DATA_DIR/arcade.db (node:sqlite)
```

- 运行环境：**Node ≥ 22.5（推荐 24 LTS）**，因为用到了内置 `node:sqlite`。
- 默认端口 `5178`，可用环境变量 `PORT` / `DATA_DIR` / `DIST_DIR` 覆盖。
- 生产数据目录建议独立放到 `/var/lib/keyboard-game`，与代码目录分开，升级代码不会碰数据。

以下命令默认用有 sudo 权限的普通用户（如 `ubuntu`）执行，`<服务器IP>`、`game.example.com` 换成你的实际值。

---

## 1. 安装 Node 24 LTS

```bash
node -v 2>/dev/null || echo "no node"
```

没有 Node 或版本低于 22.5（Ubuntu 自带源往往偏旧），用 NodeSource 官方源安装 Node 24：

```bash
sudo apt-get update
sudo apt-get install -y curl ca-certificates
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v      # 期望 v24.x
which node   # 通常是 /usr/bin/node，记下来，systemd 里要用
```

验证 `node:sqlite` 可用（输出 `sqlite ok` 即可）：

```bash
node -e "import('node:sqlite').then(()=>console.log('sqlite ok'))"
```

> 国内服务器访问 NodeSource 慢时，可从 nodejs.org 下载 `node-v24.x-linux-x64.tar.xz` 或用国内镜像安装 Node 24，解压到 `/usr/local` 后把 `node` 软链到 `/usr/bin/node` 即可。

---

## 2. 上传代码到服务器

代码在本地 `E:/AiTest/keyboard game`（Git 远程：`https://github.com/YHH-XQ/KEYBORAD-GAME.git`）。

### 方式 A：服务器直接 clone（仓库可访问时最省事）

```bash
sudo git clone https://github.com/YHH-XQ/KEYBORAD-GAME.git /opt/keyboard-game
sudo chown -R $USER:$USER /opt/keyboard-game
```

私有仓库需先用有权限的方式拉取（PAT / Deploy Key / SSH）。

### 方式 B：本地打包上传（推荐，包含本地最新代码与 deploy/ 配置）

在本地 **Git Bash** 里执行：

```bash
cd "/e/AiTest/keyboard game"
tar --exclude=./node_modules --exclude=./.git --exclude=./server/data \
    --exclude=./dist --exclude=./.workbuddy --exclude='*.tsbuildinfo' \
    -czf ../keyboard-game.tar.gz .
scp ../keyboard-game.tar.gz <用户名>@<服务器IP>:/tmp/
```

在服务器上解压：

```bash
sudo mkdir -p /opt/keyboard-game
sudo tar -xzf /tmp/keyboard-game.tar.gz -C /opt/keyboard-game
sudo chown -R $USER:$USER /opt/keyboard-game
```

> `server/data/` 被排除是故意的：里面是本机开发时的旧数据库，不要带到线上；线上数据放 `/var/lib/keyboard-game`。

---

## 3. 构建前端

```bash
cd /opt/keyboard-game
npm ci
npm run build
```

产物在 `/opt/keyboard-game/dist`（含 11 本词库，约 26 MB）。不需要跑 `npm run build:wordbooks`——词库 JSON 已随仓库提供，重新生成还需要本地的 BNC 词库源。

> 服务器内存 ≤ 1 GB 时 `vue-tsc` + `vite build` 可能吃紧：可在本地 Windows 先 `npm run build`，再把 `dist/` 和 `server/`、`package.json` 一起上传；运行时不需要 `node_modules`。

---

## 4. 先手动试跑一次

```bash
cd /opt/keyboard-game
PORT=5178 DATA_DIR=/tmp/kg-test node --disable-warning=ExperimentalWarning server/index.mjs
```

另开一个终端验证：

```bash
curl -s http://127.0.0.1:5178/api/health      # 期望返回 {"ok":true,"users":...}
curl -sI http://127.0.0.1:5178/ | head -10
```

看到 `server listening` 与 health 正常后，回到第一个终端按 `Ctrl+C` 停掉（它会优雅关闭并写完 WAL），删掉测试数据：`rm -rf /tmp/kg-test`。

---

## 5. 配置 systemd 常驻服务

```bash
# 专用低权限运行账号 + 数据目录
sudo useradd --system --no-create-home --shell /usr/sbin/nologin arcade
sudo mkdir -p /var/lib/keyboard-game
sudo chown arcade:arcade /var/lib/keyboard-game

# 安装服务单元（deploy/keyboard-game.service 已随代码上传）
sudo cp /opt/keyboard-game/deploy/keyboard-game.service /etc/systemd/system/
# 如果 which node 不是 /usr/bin/node，编辑 ExecStart 里的路径
sudo nano /etc/systemd/system/keyboard-game.service

sudo systemctl daemon-reload
sudo systemctl enable --now keyboard-game
systemctl status keyboard-game --no-pager
curl -s http://127.0.0.1:5178/api/health
```

常用运维命令：

```bash
sudo systemctl restart keyboard-game   # 重启
sudo systemctl stop keyboard-game      # 停止（会优雅关闭 SQLite）
journalctl -u keyboard-game -f         # 看实时日志
```

服务以 `arcade` 用户运行，只需要对 `/opt/keyboard-game` 有读权限（默认 755 即可），对 `/var/lib/keyboard-game` 有写权限。若启动报权限错误，优先看 `journalctl -u keyboard-game -n 50 --no-pager`；仍解决不了可先注释掉单元里的 `ProtectSystem=strict` 等加固行再排查。

---

## 6. 对外访问：Nginx 反向代理 + HTTPS（推荐）

公网直接暴露 5178 走明文 HTTP 时，**登录口令与 7 天会话 token 在链路上是明文的**（项目 README 也注明仅适合本地/局域网）。有域名请务必套 Nginx + HTTPS：

```bash
sudo apt-get install -y nginx
sudo cp /opt/keyboard-game/deploy/nginx.keyboard-game.conf /etc/nginx/sites-available/keyboard-game
sudo ln -sf /etc/nginx/sites-available/keyboard-game /etc/nginx/sites-enabled/keyboard-game
sudo rm -f /etc/nginx/sites-enabled/default

# 把 server_name 改成你的域名
sudo nano /etc/nginx/sites-available/keyboard-game

sudo nginx -t && sudo systemctl reload nginx
```

域名 A 记录指向服务器 IP、云厂商安全组放行 80/443 后，申请免费证书（certbot 会自动改好 Nginx 配置并配置 80→443 跳转）：

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d game.example.com
```

完成后访问 `https://game.example.com` 即可。

### 没有域名时的替代方案

- **个人自用（最安全省事）**：不开放 5178，用 SSH 隧道把服务器端口映射到本机：
  ```bash
  ssh -L 5178:127.0.0.1:5178 <用户名>@<服务器IP>
  ```
  然后本机浏览器打开 `http://localhost:5178`，流量全程走 SSH 加密。
- **直接 IP + 端口**：`http://<服务器IP>:5178`，需要云安全组放行 TCP 5178。明文传输，只建议临时测试或仅在可信网络内使用。
- 中国大陆服务器用域名走 80/443 需要先完成 ICP 备案；未备案时可用上面的 SSH 隧道或非 80/443 端口（同样建议套 HTTPS 证书）。

---

## 7. 防火墙

```bash
sudo ufw status
# 走 Nginx：只放行 22 / 80 / 443，不要放行 5178
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# 若采用「IP:5178 直连」方案才需要：
# sudo ufw allow 5178/tcp
```

同时检查云厂商控制台的安全组规则（阿里云/腾讯云/AWS 等）是否放行了对应端口。Node 进程默认监听所有网卡，所以**安全组和 ufw 是挡住 5178 的唯一屏障**，走 Nginx 方案时请确保 5178 没有对外放行。

---

## 8. 升级与数据备份

### 升级代码（数据不丢）

```bash
cd /opt/keyboard-game
# 重新上传并解压新代码，或 git pull
npm ci && npm run build
sudo systemctl restart keyboard-game
```

数据库 schema 迁移在启动时自动执行；数据一直在 `/var/lib/keyboard-game`，升级不会动它。

### 备份 / 恢复

SQLite 处于 WAL 模式，运行期会有 `arcade.db-wal` / `arcade.db-shm` 同目录文件。最稳妥的备份是停服后整体复制（或直接复制整个目录，包含边车文件）：

```bash
sudo systemctl stop keyboard-game
sudo mkdir -p /var/backups
sudo cp -a /var/lib/keyboard-game "/var/backups/keyboard-game-$(date +%F-%H%M)"
sudo systemctl start keyboard-game
```

恢复时停服 → 用备份目录替换 `/var/lib/keyboard-game` 内容 → `sudo chown -R arcade:arcade /var/lib/keyboard-game` → 启动。

可选定时备份（每天 04:00，保留最近 14 份）：

```bash
sudo crontab -e
# 加入：
0 4 * * * systemctl stop keyboard-game && cp -a /var/lib/keyboard-game /var/backups/kg-$(date +\%F) && systemctl start keyboard-game && ls -dt /var/backups/kg-* | tail -n +15 | xargs -r rm -rf
```

---

## 9. 常见问题排查

| 现象 | 原因 / 处理 |
| --- | --- |
| 启动报 `Cannot find module 'node:sqlite'` 或 `ERR_UNKNOWN_BUILTIN_MODULE` | Node 版本过低（需 ≥ 22.5），按第 1 步装 Node 24 |
| 启动日志 `dist : ... (不存在，请先 npm run build)` | 没构建或构建失败，回第 3 步 |
| `EACCES` / 无法打开数据库 | `/var/lib/keyboard-game` 属主不是 `arcade`，`sudo chown -R arcade:arcade /var/lib/keyboard-game` |
| 打开页面 404 或样式丢失 | Nginx 的 `proxy_pass` 必须是 `http://127.0.0.1:5178`（不带末尾斜杠），且根路径 `/` 交给它 |
| 页面能开但登录后一直「本地模式」 | 前端探测 `/api/health` 失败：确认 Nginx 把 `/api/*` 一并代理（上述整站代理已包含），并看 `journalctl -u keyboard-game` |
| 外网访问不了 | 依次查：服务是否 active → `curl 127.0.0.1:5178/api/health` → 本机防火墙 ufw → 云安全组 |
| 证书申请失败 | 域名是否解析到本机、80/443 是否在安全组放行、备案是否完成 |
| 启动时出现 `ExperimentalWarning: SQLite is an experimental feature` | 无害；服务单元已加 `--disable-warning=ExperimentalWarning` 关闭 |
