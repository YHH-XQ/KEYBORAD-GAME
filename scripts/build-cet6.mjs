/**
 * 从根目录 CET6.json 生成前端词表数据（双轨方案）：
 *
 * 1. src/data/cet6-words.ts —— 精简词表（word + 拼接释义），打包进 bundle
 *    供引擎同步取词与释义显示；去重取首条，小写化后仅保留纯 a-z 词。
 * 2. public/data/CET6.json —— 原始数据原样复制（translations + phrases 零丢失），
 *    由 src/services/phrases.ts 按需 fetch，背单词模块展示短语例句。
 *
 * 用法：node scripts/build-cet6.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = path.join(root, 'CET6.json')
const outFile = path.join(root, 'src', 'data', 'cet6-words.ts')
const publicFile = path.join(root, 'public', 'data', 'CET6.json')

const raw = JSON.parse(fs.readFileSync(source, 'utf8'))
if (!Array.isArray(raw)) throw new Error('CET6.json 顶层应为数组')

const seen = new Set()
const vocab = []
let duplicates = 0
let skipped = 0

for (const entry of raw) {
  const word = typeof entry?.word === 'string' ? entry.word.trim().toLowerCase() : ''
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
    const text = t.translation.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const type = typeof t.type === 'string' && t.type.trim() ? t.type.trim() + '. ' : ''
    parts.push(type + text)
  }
  if (parts.length === 0) {
    skipped++
    continue
  }
  seen.add(word)
  vocab.push({ word, meaning: parts.join('；') })
}

const header = `/**
 * 本文件由 scripts/build-cet6.mjs 自动生成 — 请勿手改。
 * 源：CET6.json ${raw.length} 条 → 唯一词 ${vocab.length} 个（去重 ${duplicates}，跳过 ${skipped}）。
 * 原始数据（含 phrases）原样存于 public/data/CET6.json，由 src/services/phrases.ts 按需加载。
 * 重新生成：node scripts/build-cet6.mjs
 */

export interface VocabEntry {
  word: string
  /** 中文释义，多词性以 "；" 连接（如 "n. 放弃；v. 滥用"） */
  meaning: string
}

export const VOCAB: VocabEntry[] = [
`

const body = vocab
  .map((v) => `  { word: ${JSON.stringify(v.word)}, meaning: ${JSON.stringify(v.meaning)} },`)
  .join('\n')

const footer = `
]

export const MEANING_MAP: Map<string, string> = new Map(
  VOCAB.map((v) => [v.word, v.meaning]),
)

export function meaningOf(word: string): string {
  return MEANING_MAP.get(word) ?? ''
}
`

fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, header + body + footer, 'utf8')

fs.mkdirSync(path.dirname(publicFile), { recursive: true })
fs.copyFileSync(source, publicFile)

console.log(
  `cet6-words.ts: ${vocab.length} 词（去重 ${duplicates}，跳过 ${skipped}），` +
    `${(fs.statSync(outFile).size / 1024).toFixed(0)}KB；` +
    `public/data/CET6.json 原样复制 ${(fs.statSync(publicFile).size / 1024 / 1024).toFixed(1)}MB`,
)
