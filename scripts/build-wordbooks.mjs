/**
 * 多词库构建脚本（零依赖）：
 *   node scripts/build-wordbooks.mjs
 *
 * 输入：
 *   - 根目录 CET6.json + scripts/data/ecdict-phonetics.json → 词库 cet6（现有六级精编词库；
 *     原 phrases 不足 2 条时，从 BNC/COCA 对应词 JSON 的 sentences / phrs 补充例句，不改词表与释义）
 *   - BNC/COCA 词库项目（默认 ../LocalStore/BNC_COCA_EN2CN-main/data，可用 BNC_DIR 环境变量覆盖）
 *     按每词 JSON 的 examType 归类出：初中 / 高中 / CET4 / 考研 / 雅思 / 托福 / SAT / GRE / GMAT / 商务英语
 *
 * 输出（均为生成物）：
 *   - public/data/wordbooks/<id>.json         精简词表：[[word, meaning, phonetic], ...]
 *   - public/data/wordbooks/<id>.phrases.json  短语例句：{ word: [[phrase, translation], ...] }（每词最多 2 条）
 *   - src/data/wordbooks.ts                    前端词库清单与元信息（名称 / 词数 / 可出题词数）
 *
 * 清洗规则：
 *   - word 小写化、仅保留纯 a-z、按词去重取首条、必须有释义；
 *   - 释义合并各义项（BNC 剥离「人名」类噪声义项），压缩空白，超过 160 字截断加省略号；
 *   - 音标：cet6 取 ECDICT 侧车，BNC 取 usPhone 优先、其次 ukPhone；
 *   - 只统计 3–10 字母为「可出题词数」（与游戏关卡词长范围一致，长词仍保留在词表中作干扰项）。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outDir = path.join(root, 'public', 'data', 'wordbooks')
const manifestFile = path.join(root, 'src', 'data', 'wordbooks.ts')
const bncDir = process.env.BNC_DIR
  ? path.resolve(process.env.BNC_DIR)
  : path.resolve(root, '..', 'LocalStore', 'BNC_COCA_EN2CN-main', 'data')

const MEANING_MAX = 160
const PHRASES_MAX = 2
const LEN_MIN = 3
const LEN_MAX = 10

/** 词库登记表（数组顺序即游戏内展示顺序；defaultId 为首次进入的默认词库） */
const DEFAULT_BOOK = 'cet6'
const BOOKS = [
  { id: 'junior', name: '初中英语', shortName: '初中', desc: '初中 / 中考核心词汇', bncType: '初中' },
  { id: 'senior', name: '高中英语', shortName: '高中', desc: '高中 / 高考词汇', bncType: '高中' },
  { id: 'cet4', name: 'CET4 四级', shortName: 'CET4', desc: '大学英语四级词汇', bncType: 'CET4' },
  { id: 'cet6', name: 'CET6 六级', shortName: 'CET6', desc: '大学英语六级 · 现有精编词库', source: 'cet6' },
  { id: 'kaoyan', name: '考研英语', shortName: '考研', desc: '考研英语大纲词汇', bncType: '考研' },
  { id: 'ielts', name: '雅思 IELTS', shortName: '雅思', desc: '雅思 · 留学 / 移民英语考试', bncType: 'IELTS' },
  { id: 'toefl', name: '托福 TOEFL', shortName: '托福', desc: '托福 · 北美留学英语考试', bncType: 'TOEFL' },
  { id: 'sat', name: 'SAT', shortName: 'SAT', desc: '美国本科入学学术能力测试', bncType: 'SAT' },
  { id: 'gre', name: 'GRE', shortName: 'GRE', desc: '美国研究生入学考试（学术）', bncType: 'GRE' },
  { id: 'gmat', name: 'GMAT', shortName: 'GMAT', desc: '商科 / 管理类研究生入学考试', bncType: 'GMAT' },
  { id: 'business', name: '商务英语', shortName: '商务', desc: '职场 / 商务场景英语（BEC、托业等）', bncType: '商务英语' },
]

function cleanText(raw) {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
}

function capMeaning(text) {
  return text.length > MEANING_MAX ? text.slice(0, MEANING_MAX) + '…' : text
}

function cleanPhonetic(raw) {
  let p = cleanText(raw)
  if (p.startsWith('/') && p.endsWith('/')) p = p.slice(1, -1).trim()
  return p
}

/** BNC 释义噪声：词典里的「【名】…（人名）」义项，对背单词无意义，剔除 */
function isNameGloss(text) {
  return /^【名】/.test(text) || (/人名/.test(text) && /[（(][^）)]*[）)]/.test(text))
}

// ---------------------------------------------------------------- CET6（现有词库）

function buildCet6() {
  const source = path.join(root, 'CET6.json')
  const phoneticFile = path.join(root, 'scripts', 'data', 'ecdict-phonetics.json')
  const raw = JSON.parse(fs.readFileSync(source, 'utf8'))
  if (!Array.isArray(raw)) throw new Error('CET6.json 顶层应为数组')
  const phonetics = fs.existsSync(phoneticFile)
    ? JSON.parse(fs.readFileSync(phoneticFile, 'utf8'))
    : {}

  const seen = new Set()
  const entries = []
  const phrases = {}
  let duplicates = 0
  let skipped = 0

  for (const entry of raw) {
    const word = cleanText(entry?.word).toLowerCase()
    if (!/^[a-z]+$/.test(word)) {
      skipped++
      continue
    }
    if (seen.has(word)) {
      duplicates++
      continue
    }
    const parts = []
    for (const t of Array.isArray(entry.translations) ? entry.translations : []) {
      if (typeof t?.translation !== 'string') continue
      const text = cleanText(t.translation)
      if (!text) continue
      const type = typeof t.type === 'string' && t.type.trim() ? t.type.trim() + '. ' : ''
      parts.push(type + text)
    }
    if (parts.length === 0) {
      skipped++
      continue
    }
    seen.add(word)
    entries.push([
      word,
      capMeaning(parts.join('；')),
      typeof phonetics[word] === 'string' ? cleanPhonetic(phonetics[word]) : '',
    ])
    const list = []
    const seenPhrases = new Set()
    for (const p of Array.isArray(entry.phrases) ? entry.phrases : []) {
      const phrase = cleanText(p?.phrase)
      const translation = cleanText(p?.translation)
      if (!phrase || !translation) continue
      // 原文偶有大小写重复项（如 amplitude modulation (AM)/(am)），去重后保留更多有效例句
      const key = phrase.toLowerCase() + '\u0000' + translation.toLowerCase()
      if (seenPhrases.has(key)) continue
      seenPhrases.add(key)
      list.push([phrase, translation])
      if (list.length >= PHRASES_MAX) break
    }
    if (list.length) phrases[word] = list
  }
  return { entries, phrases, stats: { raw: raw.length, duplicates, skipped } }
}

// ---------------------------------------------------------------- BNC / COCA（按 examType）

function buildFromBnc() {
  if (!fs.existsSync(bncDir)) {
    throw new Error(
      `找不到 BNC 词库目录：${bncDir}\n可通过环境变量 BNC_DIR 指定 BNC_COCA_EN2CN-main/data 路径`,
    )
  }
  const files = fs.readdirSync(bncDir).filter((f) => f.endsWith('.json'))
  /** @type {Map<string, { entries: any[][]; phrases: Record<string, any>; seen: Set<string> }>} */
  const byId = new Map()
  const wanted = new Map()
  for (const b of BOOKS) {
    if (!b.bncType) continue
    byId.set(b.id, { entries: [], phrases: {}, seen: new Set() })
    wanted.set(b.bncType, b.id)
  }

  let parsed = 0
  let skipped = 0
  for (const f of files) {
    let obj
    try {
      obj = JSON.parse(fs.readFileSync(path.join(bncDir, f), 'utf8'))
    } catch {
      skipped++
      continue
    }
    const types = Array.isArray(obj.examType) ? obj.examType : []
    if (!types.length) continue
    const ids = new Set()
    for (const t of types) {
      const id = wanted.get(t)
      if (id) ids.add(id)
    }
    if (!ids.size) continue

    const word = cleanText(obj.word).toLowerCase()
    if (!/^[a-z]+$/.test(word)) {
      skipped++
      continue
    }
    const parts = []
    for (const t of Array.isArray(obj.translations) ? obj.translations : []) {
      const text = cleanText(t)
      if (!text || isNameGloss(text)) continue
      parts.push(text)
    }
    if (!parts.length) {
      skipped++
      continue
    }
    const meaning = capMeaning(parts.join('；'))
    const phonetic = cleanPhonetic(
      (typeof obj.usPhone === 'string' && obj.usPhone.trim()) ||
        (typeof obj.ukPhone === 'string' && obj.ukPhone.trim()) ||
        '',
    )
    const phraseList = []
    for (const p of Array.isArray(obj.phrs) ? obj.phrs : []) {
      const phrase = cleanText(p?.headword)
      const translation = cleanText(p?.translation)
      if (!phrase || !translation) continue
      phraseList.push([phrase, translation])
      if (phraseList.length >= PHRASES_MAX) break
    }
    parsed++

    for (const id of ids) {
      const bucket = byId.get(id)
      if (bucket.seen.has(word)) continue
      bucket.seen.add(word)
      bucket.entries.push([word, meaning, phonetic])
      if (phraseList.length) bucket.phrases[word] = phraseList
    }
  }
  return { byId, stats: { files: files.length, parsed, skipped } }
}

// ---------------------------------------------------------------- CET6 例句补充（BNC/COCA 双语例句）

/**
 * 现有 CET6 词库部分词没有短语例句或仅 1 条：
 * 保留原有 phrases 优先，不足 PHRASES_MAX 时从 BNC/COCA 单词 JSON 的 sentences 补充双语例句；
 * 合格句子不够时再用 phrs（多词短语）兜底。只补例句，不改动词表、释义、音标。
 */
function supplementCet6Phrases(cet6) {
  const stats = {
    targets: 0,
    supplementedWords: 0,
    sentenceEntries: 0,
    phraseEntries: 0,
    noFile: 0,
    noCandidate: 0,
  }

  function candidateSentences(obj, word) {
    const list = Array.isArray(obj.sentences) ? obj.sentences : []
    const out = []
    const seen = new Set()
    const re = new RegExp(`(^|[^a-z])${word}[a-z]*([^a-z]|$)`, 'i')
    for (const s of list) {
      const en = cleanText(s?.sentence)
      const tr = cleanText(s?.translation)
      if (!en || !tr) continue
      if (!/[\u4e00-\u9fff]/.test(tr)) continue
      if (en.length < 12 || en.length > 160 || tr.length > 140) continue
      // 过滤机翻残缺：中文相对英文过短时多半丢了主干（如 “…is KS.” 只译出“的缩写是。”）
      if (tr.length < Math.max(4, Math.ceil(en.length * 0.2))) continue
      const key = en.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ en, tr, hasWord: re.test(en), len: en.length })
    }
    out.sort((a, b) => Number(b.hasWord) - Number(a.hasWord) || a.len - b.len)
    return out
  }

  function candidatePhrases(obj, word) {
    const out = []
    const seen = new Set()
    for (const p of Array.isArray(obj.phrs) ? obj.phrs : []) {
      const head = cleanText(p?.headword)
      const tr = cleanText(p?.translation)
      if (!head || !tr || head.toLowerCase() === word) continue
      if (head.length > 60 || tr.length > 90 || !head.includes(' ')) continue
      const key = head.toLowerCase() + '\u0000' + tr.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push([head, tr])
      if (out.length >= PHRASES_MAX) break
    }
    return out
  }

  for (const [word] of cet6.entries) {
    const current = cet6.phrases[word] || []
    if (current.length >= PHRASES_MAX) continue
    stats.targets++
    const file = path.join(bncDir, word + '.json')
    if (!fs.existsSync(file)) {
      stats.noFile++
      continue
    }
    let obj
    try {
      obj = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      stats.noFile++
      continue
    }
    const need = PHRASES_MAX - current.length
    const existingKeys = new Set(current.map(([a]) => a.toLowerCase()))
    const extras = candidateSentences(obj, word)
      .slice(0, need)
      .map((s) => [s.en, s.tr])
    for (const [a] of extras) existingKeys.add(a.toLowerCase())
    let phraseExtra = 0
    if (extras.length < need) {
      for (const p of candidatePhrases(obj, word)) {
        if (extras.length >= need) break
        const key = p[0].toLowerCase()
        if (existingKeys.has(key)) continue
        extras.push(p)
        existingKeys.add(key)
        phraseExtra++
      }
    }
    if (!extras.length) {
      stats.noCandidate++
      continue
    }
    cet6.phrases[word] = current.concat(extras)
    stats.supplementedWords++
    stats.phraseEntries += phraseExtra
    stats.sentenceEntries += extras.length - phraseExtra
  }
  return stats
}

// ---------------------------------------------------------------- 输出

function usableCount(entries) {
  let n = 0
  for (const [word] of entries) {
    if (word.length >= LEN_MIN && word.length <= LEN_MAX) n++
  }
  return n
}

function summarize(entries, phrases) {
  const withPhon = entries.filter((e) => e[2]).length
  const withPhr = Object.keys(phrases).length
  const lens = {}
  for (const [w] of entries) lens[w.length] = (lens[w.length] || 0) + 1
  return { withPhon, withPhr, lens }
}

function main() {
  fs.mkdirSync(outDir, { recursive: true })
  fs.mkdirSync(path.dirname(manifestFile), { recursive: true })
  // 清掉旧输出，避免已删除的词库残留
  for (const f of fs.readdirSync(outDir)) {
    if (/\.(json)$/.test(f)) fs.rmSync(path.join(outDir, f))
  }

  const cet6 = buildCet6()
  const bnc = buildFromBnc()
  const cet6Supp = supplementCet6Phrases(cet6)
  /** @type {Array<{id:string,name:string,shortName:string,desc:string,wordCount:number,usableCount:number}>} */
  const manifest = []

  for (const book of BOOKS) {
    const data = book.source === 'cet6' ? cet6 : bnc.byId.get(book.id)
    if (!data) throw new Error(`词库 ${book.id} 没有数据来源`)
    const entries = data.entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    const phrases = data.phrases

    fs.writeFileSync(path.join(outDir, book.id + '.json'), JSON.stringify(entries), 'utf8')
    if (Object.keys(phrases).length) {
      fs.writeFileSync(
        path.join(outDir, book.id + '.phrases.json'),
        JSON.stringify(phrases),
        'utf8',
      )
    }

    const wordCount = entries.length
    const usable = usableCount(entries)
    manifest.push({
      id: book.id,
      name: book.name,
      shortName: book.shortName,
      desc: book.desc,
      wordCount,
      usableCount: usable,
    })

    const sum = summarize(entries, phrases)
    const kb = (n) => (n / 1024).toFixed(0) + 'KB'
    const dataKb = fs.statSync(path.join(outDir, book.id + '.json')).size
    const phrKb = fs.existsSync(path.join(outDir, book.id + '.phrases.json'))
      ? fs.statSync(path.join(outDir, book.id + '.phrases.json')).size
      : 0
    console.log(
      `${book.id.padEnd(6)} ${book.name}: ${wordCount} 词（3–10 字母 ${usable}），` +
        `音标 ${sum.withPhon} (${((sum.withPhon / wordCount) * 100).toFixed(1)}%)，` +
        `短语 ${sum.withPhr} 词，数据 ${kb(dataKb)} + 短语 ${kb(phrKb)}`,
    )
  }

  const manifestSrc =
    `/**\n * 词库清单（由 scripts/build-wordbooks.mjs 自动生成 — 请勿手改）。\n` +
    ` * 添加新词库：在 scripts/build-wordbooks.mjs 的 BOOKS 中登记后重新运行脚本。\n */\n\n` +
    `export interface WordbookMeta {\n` +
    `  id: string\n  name: string\n  shortName: string\n  desc: string\n` +
    `  /** 词表总词数（小写纯字母、去重、有释义） */\n  wordCount: number\n` +
    `  /** 3–10 字母可出题词数（与关卡词长范围一致） */\n  usableCount: number\n}\n\n` +
    `export const DEFAULT_WORDBOOK = ${JSON.stringify(DEFAULT_BOOK)}\n\n` +
    `export const WORDBOOKS: WordbookMeta[] = [\n` +
    manifest
      .map(
        (b) =>
          `  { id: ${JSON.stringify(b.id)}, name: ${JSON.stringify(b.name)}, shortName: ${JSON.stringify(b.shortName)}, desc: ${JSON.stringify(b.desc)}, wordCount: ${b.wordCount}, usableCount: ${b.usableCount} },`,
      )
      .join('\n') +
    `\n]\n\n` +
    `export function getWordbookMeta(id: string): WordbookMeta | undefined {\n` +
    `  return WORDBOOKS.find((b) => b.id === id)\n}\n`
  fs.writeFileSync(manifestFile, manifestSrc, 'utf8')

  console.log(
    `\nBNC 扫描：${bnc.stats.files} 个文件，命中 ${bnc.stats.parsed} 词，跳过 ${bnc.stats.skipped}` +
      ` | CET6：${cet6.entries.length} 词（原始 ${cet6.stats.raw}，重复 ${cet6.stats.duplicates}，跳过 ${cet6.stats.skipped}）`,
  )
  console.log(
    `CET6 例句补充：目标 ${cet6Supp.targets} 词，补全 ${cet6Supp.supplementedWords} 词` +
      `（双语例句 ${cet6Supp.sentenceEntries} 条，短语兜底 ${cet6Supp.phraseEntries} 条），` +
      `无 BNC 文件 ${cet6Supp.noFile} 词，无可用例句 ${cet6Supp.noCandidate} 词`,
  )
  console.log(`已生成清单 ${manifestFile}`)
}

main()
