const FENCE_PATTERN = /^\s{0,3}(`{3,}|~{3,})/

function normalizeMarkdownSource(markdown: string): string {
  return markdown.replace(/\r\n?/g, "\n")
}

/**
 * 把 Markdown 源码切成可独立编辑的块。
 *
 * 空行是块边界，代码围栏内部除外；连续的非空行（含紧凑列表、引用、表格）保持为一个块，
 * 这样重新拼回时不会把紧凑列表撑成松散列表。
 */
export function splitMarkdownBlocks(markdown: string): string[] {
  const lines = normalizeMarkdownSource(markdown).split("\n")
  const blocks: string[] = []
  let current: string[] = []
  let fenceMarker: string | null = null

  const flush = () => {
    if (current.length === 0) {
      return
    }
    const block = current.join("\n").replace(/\s+$/u, "")
    if (block.trim() !== "") {
      blocks.push(block)
    }
    current = []
  }

  for (const line of lines) {
    const fenceMatch = FENCE_PATTERN.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[1].charAt(0)
      if (fenceMarker === null) {
        fenceMarker = marker
      } else if (fenceMarker === marker) {
        fenceMarker = null
      }
    }

    if (fenceMarker === null && line.trim() === "") {
      flush()
      continue
    }

    current.push(line)
  }

  flush()
  return blocks
}

/** 把块拼回 Markdown，块之间用一个空行分隔。 */
export function joinMarkdownBlocks(blocks: string[]): string {
  return blocks
    .map((block) => block.replace(/\s+$/u, ""))
    .filter((block) => block.trim() !== "")
    .join("\n\n")
}

/** 替换某一块的内容；返回新的块数组，空块会被丢弃。 */
export function replaceMarkdownBlock(blocks: string[], index: number, text: string): string[] {
  const next = [...blocks]
  next[index] = text
  return next.filter((block, position) => position === index || block.trim() !== "")
}

/** 在指定块之后插入一个空块，返回插入后的块数组与新块下标。 */
export function insertMarkdownBlockAfter(blocks: string[], index: number): { blocks: string[], index: number } {
  const next = [...blocks]
  next.splice(index + 1, 0, "")
  return { blocks: next, index: index + 1 }
}

const LIST_ITEM_PATTERN = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/u
const QUOTE_PATTERN = /^(\s*)(>\s*)(.*)$/u

const HEADING_PATTERN = /^#{1,6}\s/u
const TASK_CONTENT_PATTERN = /^\[[ xX]\]\s+/u

export type MarkdownBlockKind = "heading" | "bullet" | "task" | "ordered" | "quote" | "code" | "paragraph"

/**
 * 判断一个块在渲染态属于哪类结构。
 *
 * 编辑态要按类型套用渲染态的字号、行高和缩进，块与块之间的间距也要按类型区分，
 * 否则切块时整张卡片会上下跳。
 */
export function markdownBlockKind(text: string): MarkdownBlockKind {
  const first = normalizeMarkdownSource(text).split("\n").find((line) => line.trim() !== "") ?? ""
  if (FENCE_PATTERN.test(first)) {
    return "code"
  }
  if (HEADING_PATTERN.test(first)) {
    return "heading"
  }
  if (QUOTE_PATTERN.test(first)) {
    return "quote"
  }
  const list = LIST_ITEM_PATTERN.exec(first)
  if (list) {
    if (TASK_CONTENT_PATTERN.test(list[4] ?? "")) {
      return "task"
    }
    return /\d/u.test(list[2] ?? "") ? "ordered" : "bullet"
  }
  return "paragraph"
}

export type MarkdownBlockSpacing = "none" | "normal" | "tight" | "after-heading"

function listFamily(kind: MarkdownBlockKind): "bullet" | "ordered" | null {
  if (kind === "bullet" || kind === "task") {
    return "bullet"
  }
  if (kind === "ordered") {
    return "ordered"
  }
  return null
}

/**
 * 每个块上方的间距口径，与渲染态保持一致：标题后 8px，其余 10px；
 * 相邻的同类列表项在渲染态会被合并成一个列表，这里也不留缝。
 */
export function markdownBlockSpacing(blocks: string[]): MarkdownBlockSpacing[] {
  const kinds = blocks.map(markdownBlockKind)
  return kinds.map((kind, index) => {
    if (index === 0) {
      return "none"
    }
    const previous = kinds[index - 1] as MarkdownBlockKind
    if (previous === "heading") {
      return "after-heading"
    }
    const previousFamily = listFamily(previous)
    if (previousFamily !== null && previousFamily === listFamily(kind)) {
      return "tight"
    }
    return "normal"
  })
}

/** 光标是否位于未闭合的代码围栏内；围栏里按 Enter 应该换行而不是拆块。 */
export function isInsideFenceAt(text: string, caret: number): boolean {
  const before = normalizeMarkdownSource(text).slice(0, Math.max(0, caret)).split("\n")
  let marker: string | null = null
  for (const line of before) {
    const match = /^\s{0,3}(`{3,}|~{3,})/.exec(line)
    if (!match) {
      continue
    }
    const char = match[1].charAt(0)
    if (marker === null) {
      marker = char
    }
    else if (marker === char) {
      marker = null
    }
  }
  return marker !== null
}

export type BlockEnterAction =
  | { kind: "newline" }
  | { kind: "continuation", prefix: string }
  | { kind: "exit-marker", remaining: string }
  | { kind: "split" }

function nextListMarker(marker: string): string {
  const ordered = /^(\d{1,9})([.)])$/u.exec(marker)
  if (!ordered) {
    return marker
  }
  return `${Number(ordered[1]) + 1}${ordered[2]}`
}

/**
 * 判断在块内按 Enter 应该做什么。
 *
 * - 代码围栏内：换行，避免把代码块拆成两段；
 * - 列表/引用标记后面没有内容：清掉标记、退出该结构；
 * - 列表项有内容：新块续写同级标记（有序列表自动加一）；
 * - 其他情况：普通拆块。
 */
export function resolveBlockEnterAction(text: string, caret: number): BlockEnterAction {
  if (isInsideFenceAt(text, caret)) {
    return { kind: "newline" }
  }

  const head = normalizeMarkdownSource(text).slice(0, Math.max(0, caret))
  const lastLine = head.split("\n").pop() ?? ""
  const lineStart = head.length - lastLine.length

  const listMatch = LIST_ITEM_PATTERN.exec(lastLine)
  if (listMatch) {
    const [, indent, marker, , content] = listMatch
    if (content.trim() === "") {
      return { kind: "exit-marker", remaining: head.slice(0, lineStart).replace(/\s+$/u, "") }
    }
    return { kind: "continuation", prefix: `${indent}${nextListMarker(marker)} ` }
  }

  const quoteMatch = QUOTE_PATTERN.exec(lastLine)
  if (quoteMatch) {
    const [, indent, , content] = quoteMatch
    if (content.trim() === "") {
      return { kind: "exit-marker", remaining: head.slice(0, lineStart).replace(/\s+$/u, "") }
    }
    return { kind: "continuation", prefix: `${indent}> ` }
  }

  return { kind: "split" }
}
