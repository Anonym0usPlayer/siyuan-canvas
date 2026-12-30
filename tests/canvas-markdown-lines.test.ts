/* @vitest-environment jsdom */

import { describe, expect, it } from "vitest"

import {
  continuationMarker,
  detectLineKind,
  fromAbsoluteOffset,
  indentPixel,
  isEmptyMarkerLine,
  lineStartOffset,
  replaceLineText,
  splitDraftLines,
  toAbsoluteOffset,
} from "@/canvas/markdown-lines"

describe("markdown-lines 逐行模型", () => {
  it("按行拆分并识别语法类型", () => {
    const lines = splitDraftLines("# 标题\n- 列表\n1. 有序\n- [ ] 任务\n> 引用\n正文")
    expect(lines.map((line) => line.kind)).toEqual(["h1", "list", "ordered", "task", "quote", "text"])
  })

  it("标记类行的缩进被抽到 indent，正文不再带空格", () => {
    const [line] = splitDraftLines("    - 甲")
    expect(line.indent).toBe(4)
    expect(line.text).toBe("- 甲")
    expect(indentPixel(line.indent)).toBe(22)
  })

  it("代码行保留原始空格，避免吃掉代码缩进", () => {
    const lines = splitDraftLines("```\n    const a = 1\n```")
    expect(lines.map((line) => line.kind)).toEqual(["code", "code", "code"])
    expect(lines[1].text).toBe("    const a = 1")
  })

  it("forceCode 时整段都按代码处理", () => {
    expect(splitDraftLines("甲\n- 乙", { forceCode: true }).map((line) => line.kind)).toEqual(["code", "code"])
  })

  it("行内偏移与绝对偏移可以互相换算", () => {
    const source = "- 甲\n  - 乙"
    expect(lineStartOffset(source, 1)).toBe(4)
    expect(toAbsoluteOffset(source, 1, 2)).toBe(8)
    expect(fromAbsoluteOffset(source, 8)).toEqual({ index: 1, offset: 2 })
  })

  it("替换某行正文时保留它原来的缩进", () => {
    expect(replaceLineText("  - 甲\n- 乙", 0, "- 丙")).toBe("  - 丙\n- 乙")
  })

  it("续写标记按类型给出", () => {
    const [list] = splitDraftLines("- 甲")
    const [ordered] = splitDraftLines("3. 甲")
    const [task] = splitDraftLines("- [ ] 甲")
    const [quote] = splitDraftLines("> 甲")
    expect(continuationMarker(list)).toBe("- ")
    expect(continuationMarker(ordered)).toBe("4. ")
    expect(continuationMarker(task)).toBe("- [ ] ")
    expect(continuationMarker(quote)).toBe("> ")
  })

  it("只有标记没有内容的行被判定为空项", () => {
    expect(isEmptyMarkerLine(splitDraftLines("- ")[0])).toBe(true)
    expect(isEmptyMarkerLine(splitDraftLines("- 甲")[0])).toBe(false)
  })

  it("类型识别覆盖标题层级与普通文本", () => {
    expect(detectLineKind("### 三级")).toBe("h3")
    expect(detectLineKind("普通文字")).toBe("text")
  })
})
