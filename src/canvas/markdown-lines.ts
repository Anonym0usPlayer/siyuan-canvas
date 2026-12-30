/**
 * 逐行模型：把一个块（空行分隔的 Markdown 片段）拆成行，
 * 每行带上自己的语法类型与缩进，供编辑态逐行渲染、逐行套排版样式。
 *
 * 只做「行」这一层的事，块的切分仍由 markdown-blocks.ts 负责。
 */

export type MarkdownLineKind =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "list"
  | "ordered"
  | "task"
  | "quote"
  | "code"
  | "text"

export interface MarkdownLine {
  /** 含行首缩进的原始行 */
  raw: string
  /** 行首空格数 */
  indent: number
  /** 去掉行首缩进后的内容（标记仍在里面，如 `- 甲`、`# 标题`） */
  text: string
  kind: MarkdownLineKind
  /** 有序列表的序号；其它类型为 0 */
  ordinal: number
}

const FENCE_PATTERN = /^\s*(?:`{3,}|~{3,})/u
const HEADING_PATTERN = /^(#{1,6})(?:\s|$)/u
const TASK_PATTERN = /^([-*+])\s+\[[ xX]\](?:\s+|$)/u
const LIST_PATTERN = /^([-*+])(?:\s+|$)/u
const ORDERED_PATTERN = /^(\d+)([.)])(?:\s+|$)/u
const QUOTE_PATTERN = /^>/u

/** 一行的语法类型（不含缩进，调用方传 `text`）。 */
export function detectLineKind(text: string): MarkdownLineKind {
  const heading = HEADING_PATTERN.exec(text)
  if (heading) {
    return `h${heading[1].length}` as MarkdownLineKind
  }
  if (TASK_PATTERN.test(text)) {
    return "task"
  }
  if (ORDERED_PATTERN.test(text)) {
    return "ordered"
  }
  if (LIST_PATTERN.test(text)) {
    return "list"
  }
  if (QUOTE_PATTERN.test(text)) {
    return "quote"
  }
  return "text"
}

/**
 * 拆行。传入 `forceCode` 时整段都按代码处理（正在编辑围栏代码块的正文）。
 */
export function splitDraftLines(source: string, options: { forceCode?: boolean } = {}): MarkdownLine[] {
  const raws = source.split("\n")
  let inFence = false
  return raws.map((raw) => {
    const rawIndent = /^[ \t]*/u.exec(raw)?.[0].length ?? 0
    const text = raw.slice(rawIndent)
    let kind: MarkdownLineKind
    if (options.forceCode) {
      kind = "code"
    }
    else if (FENCE_PATTERN.test(raw)) {
      // 围栏行本身也按代码样式显示，视觉上与渲染一致
      kind = "code"
      inFence = !inFence
    }
    else if (inFence) {
      kind = "code"
    }
    else {
      kind = detectLineKind(text)
    }
    // 只有"标记类"行把缩进交给外层用 CSS 表现；正文/代码行保留原始空格，
    // 否则代码缩进、粘贴的文本会在控件里被吃掉。
    const markerKind = kind === "list" || kind === "ordered" || kind === "task" || kind === "quote"
    const indent = markerKind ? rawIndent : 0
    const body = markerKind ? text : raw
    const ordinalMatch = ORDERED_PATTERN.exec(body)
    return {
      raw,
      indent,
      text: body,
      kind,
      ordinal: ordinalMatch ? Number(ordinalMatch[1]) : 0,
    }
  })
}

/** 第 index 行在整段源码里的起始偏移（含缩进）。 */
export function lineStartOffset(source: string, index: number): number {
  const raws = source.split("\n")
  let offset = 0
  for (let i = 0; i < index && i < raws.length; i += 1) {
    offset += (raws[i] ?? "").length + 1
  }
  return offset
}

/** 行号 + 行内偏移（不含缩进）→ 整段源码里的绝对偏移。 */
export function toAbsoluteOffset(source: string, index: number, offsetInText: number): number {
  const lines = splitDraftLines(source)
  const line = lines[index]
  if (!line) {
    return source.length
  }
  return lineStartOffset(source, index) + line.indent + Math.max(0, Math.min(offsetInText, line.text.length))
}

/** 绝对偏移 → 行号与行内偏移（不含缩进）。 */
export function fromAbsoluteOffset(source: string, offset: number): { index: number; offset: number } {
  const lines = splitDraftLines(source)
  let rest = Math.max(0, Math.min(offset, source.length))
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const width = line.raw.length + 1
    if (rest < width) {
      return { index: i, offset: Math.max(0, rest - line.indent) }
    }
    rest -= width
  }
  const last = lines.length - 1
  return { index: Math.max(0, last), offset: lines[last]?.text.length ?? 0 }
}

/** 只替换某一行的正文（保留它原来的缩进），返回新的整段源码。 */
export function replaceLineText(source: string, index: number, text: string): string {
  const raws = source.split("\n")
  if (index < 0 || index >= raws.length) {
    return source
  }
  const indent = /^[ \t]*/u.exec(raws[index] ?? "")?.[0] ?? ""
  raws[index] = `${indent}${text}`
  return raws.join("\n")
}

/** 在 index 行之后插入若干行，返回新的整段源码。 */
export function insertLinesAfter(source: string, index: number, added: string[]): string {
  const raws = source.split("\n")
  const at = Math.min(Math.max(index + 1, 0), raws.length)
  raws.splice(at, 0, ...added)
  return raws.join("\n")
}

/** 行首缩进对应的左移像素：与渲染态 ul 的 22px 一级缩进对齐（4 个空格 = 一级）。 */
export function indentPixel(indent: number, unit = 22): number {
  return Math.round((indent / 4) * unit)
}

/** 续写同一列表项时要插入的标记；没有标记时返回空串。 */
export function continuationMarker(line: MarkdownLine): string {
  switch (line.kind) {
    case "task":
      return "- [ ] "
    case "list":
      return `${LIST_PATTERN.exec(line.text)?.[1] ?? "-"} `
    case "ordered": {
      const match = ORDERED_PATTERN.exec(line.text)
      return `${(line.ordinal || 1) + 1}${match?.[2] ?? "."} `
    }
    case "quote":
      return "> "
    default:
      return ""
  }
}

/** 该行是否只剩标记（如 `- `、`> `），用于「空项回车退出列表」判断。 */
export function isEmptyMarkerLine(line: MarkdownLine): boolean {
  const marker = /^(?:#{1,6}\s|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)/u.exec(line.text)
  if (!marker) {
    return false
  }
  return line.text.slice(marker[0].length).trim() === ""
}
