/**
 * 词库运行时 + 取词逻辑。
 *
 * - 词库数据按需从 `/data/wordbooks/<id>.json` 加载（构建产物，见 scripts/build-wordbooks.mjs）；
 *   数组格式为 [word, meaning, phonetic] 元组，含中文释义与音标；
 * - 切换词库时只替换 `active` 运行时（按词长分桶 / 释义与音标索引 / 词集合 / 范围池缓存）；
 * - 其余模块通过 pickAnyWord / meaningOf / phoneticOf / buildMeaningOptions 等同步函数访问当前词库，
 *   因此词库必须在进入游戏界面前完成加载（App 启动时由 useWordbook.bootWordbook() 保证）。
 */

export interface VocabEntry {
  word: string
  meaning: string
  phonetic: string
}

const LEN_MIN = 3
const LEN_MAX = 10

interface BookRuntime {
  id: string
  vocab: VocabEntry[]
  /** 按实际词长分桶（3~10） */
  byLen: string[][]
  meaningMap: Map<string, string>
  phoneticMap: Map<string, string>
  wordSet: Set<string>
  /** 范围池缓存（关卡词长范围固定，命中率极高） */
  poolCache: Map<string, string[]>
}

const cache = new Map<string, BookRuntime>()
/** 运行时词库缓存上限（LRU，保留最近用过的几本，限制常驻内存；当前激活词库始终保留） */
const MAX_CACHED_BOOKS = 4
let active: BookRuntime | null = null
let activeId = ''

function buildRuntime(id: string, vocab: VocabEntry[]): BookRuntime {
  const byLen: string[][] = []
  const meaningMap = new Map<string, string>()
  const phoneticMap = new Map<string, string>()
  const wordSet = new Set<string>()
  for (const { word, meaning, phonetic } of vocab) {
    wordSet.add(word)
    meaningMap.set(word, meaning)
    phoneticMap.set(word, phonetic)
    if (word.length >= LEN_MIN && word.length <= LEN_MAX) (byLen[word.length] ??= []).push(word)
  }
  return { id, vocab, byLen, meaningMap, phoneticMap, wordSet, poolCache: new Map() }
}

/**
 * 加载并激活指定词库（已加载过则直接用缓存）。
 * 同时只激活一个词库；失败时抛错且保持原词库不变。
 */
export async function loadWordbook(id: string): Promise<void> {
  if (activeId === id) return
  let rt = cache.get(id)
  if (!rt) {
    const res = await fetch(`/data/wordbooks/${encodeURIComponent(id)}.json`, {
      cache: 'force-cache',
    })
    if (!res.ok) throw new Error(`wordbook ${id} → ${res.status}`)
    const rows = (await res.json()) as unknown
    if (!Array.isArray(rows)) throw new Error(`wordbook ${id} 数据格式异常`)
    const vocab: VocabEntry[] = []
    for (const row of rows) {
      if (!Array.isArray(row)) continue
      const word = row[0]
      if (typeof word !== 'string' || !word) continue
      vocab.push({
        word,
        meaning: typeof row[1] === 'string' ? row[1] : '',
        phonetic: typeof row[2] === 'string' ? row[2] : '',
      })
    }
    rt = buildRuntime(id, vocab)
    cache.set(id, rt)
    // 超过上限时淘汰最久未用的非激活词库；旧激活词库在本次加载完成前不淘汰
    for (const key of cache.keys()) {
      if (cache.size <= MAX_CACHED_BOOKS) break
      if (key === id || key === activeId) continue
      cache.delete(key)
    }
  } else {
    // 命中缓存：移动到 Map 尾部，作为最近使用
    cache.delete(id)
    cache.set(id, rt)
  }
  active = rt
  activeId = id
}

/** 当前词库是否包含该单词（用于收藏 / 待复习词源按当前词库过滤） */
export function hasWord(word: string): boolean {
  return !!active && active.wordSet.has(word)
}

export function meaningOf(word: string): string {
  return active?.meaningMap.get(word) ?? ''
}

export function phoneticOf(word: string): string {
  return active?.phoneticMap.get(word) ?? ''
}

function poolFor(rt: BookRuntime, lo: number, hi: number): string[] {
  const key = lo + '-' + hi
  let pool = rt.poolCache.get(key)
  if (!pool) {
    pool = []
    for (let len = lo; len <= hi; len++) {
      if (rt.byLen[len]) pool = pool.concat(rt.byLen[len])
    }
    rt.poolCache.set(key, pool)
  }
  return pool
}

/** 从候选池随机取词，避开 recent 中的近期用词（池空返回 null） */
function takeFromPool(pool: string[], recent?: Set<string>): string | null {
  if (pool.length === 0) return null
  let word = pool[0]
  for (let attempt = 0; attempt < 12; attempt++) {
    word = pool[Math.floor(Math.random() * pool.length)]
    if (!recent || !recent.has(word)) break
  }
  recent?.add(word)
  // 控制 recent 体积（Set 保持插入序，删除最早插入的词）
  if (recent && recent.size > 40) {
    const arr = [...recent]
    for (let i = 0; i < arr.length - 30; i++) recent.delete(arr[i])
  }
  return word
}

/**
 * 从当前词库 [minLen, maxLen] 范围内随机取一个词，避开 recent 中的近期用词。
 * 连续 12 次都撞上 recent 时直接采用；recent 超 40 时裁到 30。
 */
export function pickWord(minLen: number, maxLen: number, recent?: Set<string>): string {
  if (!active) return ''
  const lo = Math.max(LEN_MIN, Math.min(minLen, maxLen))
  const hi = Math.min(LEN_MAX, Math.max(minLen, maxLen))
  const pool = poolFor(active, lo, hi)
  if (pool.length === 0) {
    return active.vocab[Math.floor(Math.random() * active.vocab.length)]?.word ?? ''
  }
  return takeFromPool(pool, recent) ?? pool[0]
}

/**
 * 按指定词源池取词：pool 非空时只从该池取（收藏 / 待复习），
 * 池为空时回退到当前词库全库，保证任何关卡都有词可出。
 * @param pool 已按词长过滤的候选池；null / [] 表示全库
 */
export function pickAnyWord(
  pool: string[] | null,
  minLen: number,
  maxLen: number,
  recent?: Set<string>,
): string {
  if (pool && pool.length > 0) return takeFromPool(pool, recent) ?? pool[0]
  return pickWord(minLen, maxLen, recent)
}

/** 按词源池预生成 n 个词（单词模式预览队列用） */
export function getRandomWordsFrom(
  n: number,
  pool: string[] | null,
  minLen: number,
  maxLen: number,
  recent?: Set<string>,
): string[] {
  const out: string[] = []
  for (let i = 0; i < n; i++) out.push(pickAnyWord(pool, minLen, maxLen, recent))
  return out
}

/** 预生成 n 个词（单词模式预览队列用） */
export function getRandomWords(
  n: number,
  minLen: number,
  maxLen: number,
  recent?: Set<string>,
): string[] {
  const out: string[] = []
  for (let i = 0; i < n; i++) out.push(pickWord(minLen, maxLen, recent))
  return out
}

/** 射击模式生成：尽量避免与存活敌人首字母相同（最多重试 5 次） */
export function pickDistinctWord(
  minLen: number,
  maxLen: number,
  recent: Set<string>,
  aliveFirstLetters: Set<string>,
): string {
  return pickDistinctFrom(null, minLen, maxLen, recent, aliveFirstLetters)
}

/** 按词源池生成射击模式单词：尽量避免与存活敌人首字母相同 */
export function pickDistinctFrom(
  pool: string[] | null,
  minLen: number,
  maxLen: number,
  recent: Set<string>,
  aliveFirstLetters: Set<string>,
): string {
  for (let i = 0; i < 5; i++) {
    const w = pickAnyWord(pool, minLen, maxLen, recent)
    if (!aliveFirstLetters.has(w[0])) return w
    recent.delete(w) // 不满意则不占用 recent 名额
  }
  return pickAnyWord(pool, minLen, maxLen, recent)
}

/**
 * 生成四选一中文释义选项：正确项 + 当前词库内随机不重复干扰项，洗牌后返回。
 * 背单词·选择与「英译中」模式共用（返回数组下标即选项顺序，答对判定用 indexOf(correct)）。
 */
export function buildMeaningOptions(correct: string, count = 4): string[] {
  const options = [correct]
  const vocab = active?.vocab ?? []
  for (let guard = 0; options.length < count && guard < 200 && vocab.length > 0; guard++) {
    const m = vocab[Math.floor(Math.random() * vocab.length)].meaning
    if (m && !options.includes(m)) options.push(m)
  }
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return options
}
