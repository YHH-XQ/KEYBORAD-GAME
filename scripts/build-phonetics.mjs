/**
 * 从 ECDICT CSV 抽取 CET6 词表对应的音标，生成轻量侧车文件。
 *
 * 输入：scripts/data/ecdict.csv  —— 从 https://github.com/skywind3000/ECDICT 下载，不入库
 * 输出：scripts/data/ecdict-phonetics.json —— word → phonetic，入库供 build-wordbooks.mjs 合并到 cet6 词库
 *
 * 用法：node scripts/build-phonetics.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const ecdictFile = path.join(root, 'scripts', 'data', 'ecdict.csv')
const cet6File = path.join(root, 'CET6.json')
const outFile = path.join(root, 'scripts', 'data', 'ecdict-phonetics.json')

if (!fs.existsSync(ecdictFile)) {
  throw new Error(`找不到 ${ecdictFile}，请先下载 ECDICT 的 ecdict.csv 放到该路径`)
}

const raw = JSON.parse(fs.readFileSync(cet6File, 'utf8'))
if (!Array.isArray(raw)) throw new Error('CET6.json 顶层应为数组')

// 与 build-wordbooks.mjs 中 CET6 分支保持同一取词规则：小写 a-z 纯词、去重取首条、至少一条有效释义
const wanted = new Set()
for (const entry of raw) {
  const word = typeof entry?.word === 'string' ? entry.word.trim().toLowerCase() : ''
  if (!/^[a-z]+$/.test(word) || wanted.has(word)) continue
  const valid = (Array.isArray(entry.translations) ? entry.translations : []).some(
    (t) => typeof t?.translation === 'string' && t.translation.replace(/\s+/g, ' ').trim(),
  )
  if (valid) wanted.add(word)
}

/**
 * 轻量 CSV 解析：只需第 1、2 列，但要跨过后面字段里带引号的逗号和换行。
 */
function extractPhonetics(text, wanted) {
  const map = {}
  let row = []
  let field = ''
  let inQuotes = false
  let found = 0

  const finishRow = () => {
    row.push(field)
    const word = String(row[0] ?? '').trim().toLowerCase()
    if (wanted.has(word) && !map[word]) {
      const phonetic = String(row[1] ?? '').trim()
      if (phonetic) {
        map[word] = phonetic
        found++
      }
    }
    row = []
    field = ''
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"' && field === '') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      if (field.endsWith('\r')) field = field.slice(0, -1)
      finishRow()
      if (found === wanted.size) return map
    } else {
      field += ch
    }
  }
  if (row.length || field) finishRow()
  return map
}

const text = fs.readFileSync(ecdictFile, 'utf8').replace(/^\uFEFF/, '')
const map = extractPhonetics(text, wanted)
const sorted = Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]]))

fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(sorted, null, 2) + '\n', 'utf8')

console.log(
  `ecdict-phonetics.json: ${Object.keys(sorted).length}/${wanted.size} 词命中音标` +
    `（缺失 ${wanted.size - Object.keys(sorted).length}），` +
    `${(fs.statSync(outFile).size / 1024).toFixed(0)}KB`,
)
