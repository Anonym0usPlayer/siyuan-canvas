/** 编辑态 textarea 里的 Tab / Shift+Tab 行首缩进。 */

export const INDENT_UNIT = "    "

export interface IndentResult {
  value: string
  start: number
  end: number
}

interface LineSpan {
  oldStart: number
  newStart: number
  /** 行首被插入（正数）或删除（负数）的字符数 */
  delta: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** 行首需要去掉的字符数：一个制表符或最多 4 个空格。 */
function outdentWidth(line: string): number {
  if (line.startsWith("\t")) {
    return 1
  }
  const spaces = /^ {1,4}/.exec(line)
  return spaces ? spaces[0].length : 0
}

/** 把整个选区（或光标所在行）按行首缩进/反缩进，并重新映射光标位置。 */
export function indentMarkdownLines(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  outdent = false,
): IndentResult {
  const start = clamp(selectionStart, 0, value.length)
  const end = clamp(selectionEnd, start, value.length)

  const blockStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1
  const nextBreak = value.indexOf("\n", end)
  const blockEnd = nextBreak === -1 ? value.length : nextBreak
  const block = value.slice(blockStart, blockEnd)
  const lines = block.split("\n")

  const spans: LineSpan[] = []
  const nextLines: string[] = []
  let oldOffset = blockStart
  let newOffset = blockStart
  lines.forEach((line, index) => {
    const delta = outdent ? -outdentWidth(line) : INDENT_UNIT.length
    const nextLine = outdent ? line.slice(-delta) : INDENT_UNIT + line
    if (index > 0) {
      oldOffset += 1
      newOffset += 1
    }
    spans.push({ oldStart: oldOffset, newStart: newOffset, delta })
    nextLines.push(nextLine)
    oldOffset += line.length
    newOffset += nextLine.length
  })

  const nextBlock = nextLines.join("\n")
  const result = `${value.slice(0, blockStart)}${nextBlock}${value.slice(blockEnd)}`
  if (result === value) {
    return { value, start, end }
  }

  const mapPosition = (position: number): number => {
    for (let index = spans.length - 1; index >= 0; index -= 1) {
      const span = spans[index]
      if (position < span.oldStart) {
        continue
      }
      const within = position - span.oldStart
      if (span.delta >= 0) {
        // 缩进：行首位置留在行首，其余字符整体右移
        return span.newStart + (within === 0 ? 0 : within + span.delta)
      }
      // 反缩进：落在被删掉的首部空格里时贴到行首
      return span.newStart + Math.max(0, within + span.delta)
    }
    return position
  }

  return { value: result, start: mapPosition(start), end: mapPosition(end) }
}

/** 把缩进结果写回 textarea，并恢复选区。 */
export function applyMarkdownIndent(
  element: HTMLTextAreaElement,
  outdent: boolean,
): IndentResult | null {
  const { value, start, end } = indentMarkdownLines(
    element.value,
    element.selectionStart ?? 0,
    element.selectionEnd ?? 0,
    outdent,
  )
  if (value === element.value) {
    return null
  }
  element.value = value
  element.setSelectionRange(start, end)
  return { value, start, end }
}
