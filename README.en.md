# Neon Typing Arcade · 霓虹打字街机

English | [简体中文](README.md)

> Note: the Chinese [README.md](README.md) is the source of truth. This English page is a condensed translation and may lag behind (mobile support, study mode and the 11-book multi-wordbook data pipeline — 初中 / 高中 / CET4 / CET6 / 考研 / IELTS / TOEFL / SAT / GRE / GMAT / Business English, switchable in-game — are documented there).

A CRT neon arcade–style typing game: your keyboard is your weapon. Built with Vue 3 + TypeScript + Vite, the frontend has zero runtime dependencies (sound effects are synthesized in real time with Web Audio); a local Node storage service using the built-in `node:sqlite` (zero third-party dependencies) adds multi-user support and cross-browser sync.

> Runtime requirement: **Node ≥ 22.5** (Node 22.13+ or 24 LTS recommended for an unflagged `node:sqlite`; Node 22.x prints an `ExperimentalWarning` on first load, silence it with `--disable-warning=ExperimentalWarning`).

## Getting Started

```bash
npm install
npm run dev      # Dev server (storage API embedded as Vite middleware)
npm run build    # Type check + production build
npm run preview  # Preview the build output (storage API embedded too)
npm run server   # Run the storage service standalone, serving dist/ (run npm run build first)
npm run start    # Build + run standalone — one-stop production deployment
```

- **Dev / Preview**: a plugin in `vite.config.ts` mounts `/api/*` directly into Vite, so `npm run dev` works out of the box with no extra service to start.
- **Production**: `npm run start` (or `npm run build && npm run server`) serves both the pages and the storage API at `http://localhost:5178`; use the `PORT` / `DATA_DIR` / `DIST_DIR` environment variables to customize the port, data directory, and static directory.

## Multi-User & Cross-Browser Sync

localStorage is isolated per browser by design and cannot sync across browsers. This project therefore uses a **local Node storage service with SQLite (`node:sqlite`) persistence**:

- On entering the game you sign in on the login screen with a **player name + passphrase** (or pick an existing player and enter its passphrase). The name is the profile identity — the same name and passphrase in any browser resolve to the same profile;
- **Passphrase protection**: first use of a name creates the profile and sets its passphrase (4–64 chars); existing profiles require the correct passphrase (401 otherwise). Passphrases are stored as **scrypt hashes with a per-user salt** in `server/data/arcade.db`; plaintext is never stored or returned, and no API exposes the salt or hash;
- **Sessions (7 days)**: a successful sign-in issues a random token kept in the server-side session table, valid for **7 days** and pruned automatically once expired. The browser remembers `{ id, name, token, expiresAt }` and restores the session within those 7 days;
- **Authorization**: every `/api/users/:id/*` read/write requires `Authorization: Bearer <token>`, and the token must belong to that `:id` (401 otherwise);
- **Sign-out / switching players**: switching players from the home badge calls `/api/auth/logout`, revoking the current token immediately and returning to the login screen;
- Each player's **best records (word / shooting modes) and settings** are stored centrally in the SQLite database `server/data/arcade.db` on the server side; the frontend reads and writes over HTTP (`/api/*`). Different browsers talking to the same service stay in sync automatically;
- On score submission the **server performs a max-merge** (score first, level second), so concurrent submissions from multiple browsers never overwrite each other;
- The home screen shows a badge with the current player; click it to **switch players**;
- If the storage service is unreachable, the game **automatically falls back to offline mode** (the home screen shows "Local Mode"), keeping data in localStorage — identical to the previous behavior. Once the service is back, signing in again restores sync.

> Note: the sync granularity is "same player name in another browser sees the same profile" — there is no real-time push across tabs.
>
> Legacy profiles created before passphrases (name only) are bound to the passphrase supplied on their first passphrase login.
>
> **Automatic migration from the old `server/data/db.json`**: on first startup, if `db.json` exists and has not been imported yet, all users, profiles and sessions are imported into `arcade.db` in a single transaction, then `db.json` is renamed to `db.json.migrated-<timestamp>` as a backup. A corrupt or malformed `db.json` aborts startup with an error and is left untouched.
>
> Security boundary: traffic is plain HTTP (including LAN), so passphrases and tokens are not encrypted in transit — suitable for local/LAN casual play only, do not reuse important passwords. There is no login rate limiting or password recovery yet.

## Gameplay

Both modes share the same level-based framework: after picking a mode on the home screen you enter the **level select** screen, where 12 levels are shown as a grid of difficulty parameters (quota / time limit / word length). Pick a level with the arrow keys, press Enter to start right from that level (score accumulates from zero), or simply pick level 1 for the classic run. Each level starts with a 3-second countdown; complete the quota within the time limit to clear it and earn a time bonus based on the seconds left, then press Enter for the next level. Beyond level 12 the difficulty extrapolates endlessly. The run ends when time runs out (or, in shooting mode, when all 3 lives are gone).

- **Word Mode**: the current word is displayed in large type — type it letter by letter; each completed word adds +1 to the quota, with the next 3 words previewed below.
- **Shooting Mode** (ZType-style): enemy ships carrying words descend from above. Type the first letter of any living ship to lock onto it, finish the word to fire a laser and destroy it. A ship reaching the kill line at the bottom costs one life — you have 3.

## Scoring & Combo

- Word points = word length × 10, +50% perfect bonus for zero mistakes, multiplied by the current combo multiplier
- Combo 5 / 10 / 20 / 35 → multiplier ×1.5 / ×2 / ×3 / ×4; a mistake resets it
- Level-clear time bonus = seconds left × 25 × current level
- Best records per mode (score / WPM / accuracy / level) are saved to the player's profile in the storage service

## Storage Service API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health probe (used by the frontend for offline fallback) |
| GET | `/api/users` | Player list (id / name / createdAt only, shown on the login screen) |
| POST | `/api/users` `{ name, password }` | Sign in / first-time register: creates the profile and sets its passphrase if the name is new; an existing name requires the right passphrase (401 otherwise); returns `{ user, token, expiresAt }` |
| POST | `/api/auth/logout` (Bearer) | Sign out: revoke the current token |
| GET | `/api/users/:id/state` (Bearer) | Fetch a player's profile (best records for all modes + settings + favorites + memory) |
| PUT | `/api/users/:id/best/:mode` `{ rec }` (Bearer) | Submit a run result; server-side max merge |
| PUT | `/api/users/:id/settings` `{ settings }` (Bearer) | Overwrite saved settings |

Auth header: `Authorization: Bearer <token>`; the token is a 64-char hex random string valid for 7 days; expired or revoked tokens return 401.

Data is persisted to `server/data/arcade.db` (Node built-in `node:sqlite`, WAL mode + explicit transactions; `arcade.db-wal` / `arcade.db-shm` sidecar files appear at runtime). The whole `server/data/` directory is listed in `.gitignore`. For backups copy the sidecar files together, or stop the server first (`server/index.mjs` closes the database on `SIGINT`/`SIGTERM` so WAL checkpoints cleanly).

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| ← / → | Select mode on the home screen / move cursor on level select |
| ↑ / ↓ | Move cursor across rows on level select |
| Enter | Open level select from home / start on level select / next level after a clear / replay on the result screen |
| Esc | Back to home on level select / pause & resume in game |
| A-Z | Type letters |
| Switching tabs | Auto pause |

Use the ⚙ settings in the bottom-right corner to toggle sound effects and the on-screen virtual keyboard (synced with the player profile).

## Project Structure

```
server/                      # Local storage service (Node native http + built-in node:sqlite)
├── store.mjs                # Business layer: passphrase hashing / sessions / state normalization & max merge (async API)
├── db/
│   ├── schema.mjs           # Portable SQL schema + versioned migrations (eases a future move to PostgreSQL / MySQL)
│   └── sqlite.mjs           # SQLite adapter: connection / PRAGMA / schema migration / legacy db.json import / queries
├── handler.mjs              # Shared API request handler (used by both Vite middleware and standalone server)
├── handler.d.mts            # Type declarations for vite.config.ts
└── index.mjs                # Production entry: standalone server + dist/ hosting + graceful shutdown (WAL checkpoint)
src/
├── App.vue                  # Screen state machine: boot → login → home → levelSelect → game → result
├── types.ts                 # GameMode / LevelConfig / ModeEngine contracts
├── services/
│   └── api.ts               # Storage API client (/api/*)
├── data/
│   ├── levels.ts            # 12-level difficulty table + endless extrapolation
│   └── words.ts             # 2800+ English word bank (6 length tiers)
├── composables/
│   ├── engineBase.ts        # Shared level-flow base for both modes (countdown/timer/scoring/settlement)
│   ├── useWordMode.ts       # Word mode engine
│   ├── useShootingMode.ts   # Shooting mode engine (non-reactive positions + direct DOM writes)
│   ├── useAuth.ts           # Multi-user session: sign-in / remember player / offline fallback
│   ├── useAudio.ts          # Web Audio synthesized SFX
│   ├── useGameLoop.ts       # requestAnimationFrame loop
│   ├── useScore.ts          # Word points / multiplier / time bonus
│   ├── useTyping.ts         # WPM / accuracy stats
│   └── useScores / useSettings / useStorage  # In-memory state + server sync + local cache fallback
└── components/              # HUD, arenas, enemy ships, overlays, login screen, level select, virtual keyboard, etc.
```