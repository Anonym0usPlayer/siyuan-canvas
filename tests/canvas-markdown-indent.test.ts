import { describe, expect, it } from "vitest"

import { applyMarkdownIndent, indentMarkdownLines } from "@/canvas/markdown-indent"

describe("indentMarkdownLines", () => {
  it("光标所在行整体右移 4 个空格，光标跟着右移", () => {
    const result = indentMarkdownLines("- 甲", 3, 3)
    expect(result.value).toBe("    - 甲")
    expect(result.start).toBe(7)
    expect(result.end).toBe(7)
  })

  it("跨行选中时每一行都加缩进，选区仍覆盖这些行", () => {
    const value = "- 甲\n- 乙\n- 丙"
    const result = indentMarkdownLines(value, 0, value.length)
    expect(result.value).toBe("    - 甲\n    - 乙\n    - 丙")
    // 选区起点停在首行行首，终点落在末行末尾
    expect(result.start).toBe(0)
    expect(result.end).toBe(result.value.length)
  })

  it("空行按 Tab 会得到 4 个空格", () => {
    const result = indentMarkdownLines("甲\n\n乙", 2, 2)
    expect(result.value).toBe("甲\n    \n乙")
  })

  it("Shift+Tab 去掉最多 4 个前导空格", () => {
    const result = indentMarkdownLines("      - 甲", 9, 9, true)
    expect(result.value).toBe("  - 甲")
  })

  it("Shift+Tab 遇到制表符只去一个", () => {
    const result = indentMarkdownLines("\t- 甲", 4, 4, true)
    expect(result.value).toBe("- 甲")
  })

  it("行首没有缩进时反缩进是空操作", () => {
    const result = indentMarkdownLines("- 甲", 2, 2, true)
    expect(result.value).toBe("- 甲")
    expect(result.start).toBe(2)
  })

  it("多行反缩进把每行各自的前导空格删掉", () => {
    const value = "    - 甲\n  - 乙"
    const result = indentMarkdownLines(value, 0, value.length, true)
    expect(result.value).toBe("- 甲\n- 乙")
    expect(result.start).toBe(0)
    expect(result.end).toBe(result.value.length)
  })

  it("只缩进光标所在的那一行，不影响相邻行", () => {
    const value = "甲\n乙\n丙"
    const result = indentMarkdownLines(value, 3, 3)
    expect(result.value).toBe("甲\n    乙\n丙")
    expect(result.start).toBe(7)
  })
})

describe("applyMarkdownIndent", () => {
  it("把结果写回 textarea 并恢复选区", () => {
    const element = {
      value: "- 甲",
      selectionStart: 3,
      selectionEnd: 3,
      setSelectionRange(start: number, end: number) {
        this.selectionStart = start
        this.selectionEnd = end
      },
    } as unknown as HTMLTextAreaElement

    const result = applyMarkdownIndent(element, false)
    expect(result?.value).toBe("    - 甲")
    expect(element.value).toBe("    - 甲")
    expect(element.selectionStart).toBe(7)
  })

  it("内容没变化时返回 null，方便调用方跳过重写", () => {
    const element = {
      value: "- 甲",
      selectionStart: 0,
      selectionEnd: 0,
      setSelectionRange() {},
    } as unknown as HTMLTextAreaElement
    expect(applyMarkdownIndent(element, true)).toBeNull()
  })
})
