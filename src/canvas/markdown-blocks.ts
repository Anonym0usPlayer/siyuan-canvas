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
