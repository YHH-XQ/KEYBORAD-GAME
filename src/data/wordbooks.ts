/**
 * 词库清单（由 scripts/build-wordbooks.mjs 自动生成 — 请勿手改）。
 * 添加新词库：在 scripts/build-wordbooks.mjs 的 BOOKS 中登记后重新运行脚本。
 */

export interface WordbookMeta {
  id: string
  name: string
  shortName: string
  desc: string
  /** 词表总词数（小写纯字母、去重、有释义） */
  wordCount: number
  /** 3–10 字母可出题词数（与关卡词长范围一致） */
  usableCount: number
}

export const DEFAULT_WORDBOOK = "cet6"

export const WORDBOOKS: WordbookMeta[] = [
  { id: "junior", name: "初中英语", shortName: "初中", desc: "初中 / 中考核心词汇", wordCount: 5202, usableCount: 4984 },
  { id: "senior", name: "高中英语", shortName: "高中", desc: "高中 / 高考词汇", wordCount: 10084, usableCount: 9294 },
  { id: "cet4", name: "CET4 四级", shortName: "CET4", desc: "大学英语四级词汇", wordCount: 14447, usableCount: 12793 },
  { id: "cet6", name: "CET6 六级", shortName: "CET6", desc: "大学英语六级 · 现有精编词库", wordCount: 3990, usableCount: 3543 },
  { id: "kaoyan", name: "考研英语", shortName: "考研", desc: "考研英语大纲词汇", wordCount: 14466, usableCount: 13322 },
  { id: "ielts", name: "雅思 IELTS", shortName: "雅思", desc: "雅思 · 留学 / 移民英语考试", wordCount: 11013, usableCount: 9247 },
  { id: "toefl", name: "托福 TOEFL", shortName: "托福", desc: "托福 · 北美留学英语考试", wordCount: 10568, usableCount: 9301 },
  { id: "sat", name: "SAT", shortName: "SAT", desc: "美国本科入学学术能力测试", wordCount: 9348, usableCount: 7713 },
  { id: "gre", name: "GRE", shortName: "GRE", desc: "美国研究生入学考试（学术）", wordCount: 20256, usableCount: 16181 },
  { id: "gmat", name: "GMAT", shortName: "GMAT", desc: "商科 / 管理类研究生入学考试", wordCount: 6973, usableCount: 5600 },
  { id: "business", name: "商务英语", shortName: "商务", desc: "职场 / 商务场景英语（BEC、托业等）", wordCount: 6771, usableCount: 5733 },
]

export function getWordbookMeta(id: string): WordbookMeta | undefined {
  return WORDBOOKS.find((b) => b.id === id)
}
