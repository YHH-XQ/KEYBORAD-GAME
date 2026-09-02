/** 命名空间化 localStorage 访问（JSON 安全解析） */

const NS = 'tg.v1.'

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(NS + key)
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(NS + key, JSON.stringify(value))
  } catch {
    // 存储不可用（隐私模式等）时静默失败
  }
}
