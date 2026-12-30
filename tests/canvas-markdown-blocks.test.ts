import { describe, expect, it } from "vitest"

import {
  insertMarkdownBlockAfter,
  isInsideFenceAt,
  joinMarkdownBlocks,
  replaceMarkdownBlock,
  resolveBlockEnterAction,
  splitMarkdownBlocks,
} from "@/canvas/markdown-blocks"

describe("splitMarkdownBlocks", () => {
  it("按空行切分段落", () => {
    expect(splitMarkdownBlocks("第一段\n\n第二段")).toEqual(["第一段", "第二段"])
  })

  it("保留紧凑列表为一个块", () => {
    expect(splitMarkdownBlocks("- 一\n- 二\n\n结尾")).toEqual(["- 一\n- 二", "结尾"])
  })

  it("代码围栏内的空行不切分", () => {
    const markdown = "前\n\n```ts\nconst a = 1\n\nconst b = 2\n```\n\n后"
    expect(splitMarkdownBlocks(markdown)).toEqual([
      "前",
      "```ts\nconst a = 1\n\nconst b = 2\n```",
      "后",
    ])
  })

  it("空内容返回空数组", () => {
    expect(splitMarkdownBlocks("")).toEqual([])
    expect(splitMarkdownBlocks("   \n\n  ")).toEqual([])
  })

  it("把 CRLF 归一化", () => {
    expect(splitMarkdownBlocks("甲\r\n\r\n乙")).toEqual(["甲", "乙"])
  })
})

describe("joinMarkdownBlocks", () => {
  it("用空行重新拼接并丢弃空块", () => {
    expect(joinMarkdownBlocks(["甲", "", "乙  "])).toBe("甲\n\n乙")
  })

  it("与切分保持往返一致", () => {
    const markdown = "## 标题\n\n- 一\n- 二\n\n> 引用"
    expect(joinMarkdownBlocks(splitMarkdownBlocks(markdown))).toBe(markdown)
  })
})

describe("replaceMarkdownBlock / insertMarkdownBlockAfter", () => {
  it("替换指定块", () => {
    expect(replaceMarkdownBlock(["甲", "乙"], 1, "丙")).toEqual(["甲", "丙"])
  })

  it("在指定块之后插入空块", () => {
    const result = insertMarkdownBlockAfter(["甲", "乙"], 0)
    expect(result.blocks).toEqual(["甲", "", "乙"])
    expect(result.index).toBe(1)
  })
})

describe("isInsideFenceAt", () => {
  it("未闭合的围栏内返回 true", () => {
    expect(isInsideFenceAt("```ts\nconst a = 1", 16)).toBe(true)
  })

  it("围栏闭合之后返回 false", () => {
    const text = "```\ncode\n```\n后续"
    expect(isInsideFenceAt(text, text.length)).toBe(false)
  })

  it("波浪线围栏同样识别", () => {
    expect(isInsideFenceAt("~~~\nx", 5)).toBe(true)
  })

  it("普通文本返回 false", () => {
    expect(isInsideFenceAt("甲乙", 1)).toBe(false)
  })
})

describe("resolveBlockEnterAction", () => {
  it("普通段落返回拆块", () => {
    expect(resolveBlockEnterAction("甲乙", 1)).toEqual({ kind: "split" })
  })

  it("代码围栏内返回换行", () => {
    expect(resolveBlockEnterAction("```\ncode", 8)).toEqual({ kind: "newline" })
  })

  it("无序列表续写相同标记", () => {
    expect(resolveBlockEnterAction("- 甲", 3)).toEqual({ kind: "continuation", prefix: "- " })
  })

  it("有序列表序号自动加一", () => {
    expect(resolveBlockEnterAction("1. 甲", 4)).toEqual({ kind: "continuation", prefix: "2. " })
  })

  it("续写保留缩进", () => {
    expect(resolveBlockEnterAction("  - 甲", 5)).toEqual({ kind: "continuation", prefix: "  - " })
  })

  it("空列表项回车清掉标记", () => {
    expect(resolveBlockEnterAction("- 甲\n- ", 6)).toEqual({ kind: "exit-marker", remaining: "- 甲" })
  })

  it("引用行续写", () => {
    expect(resolveBlockEnterAction("> 甲", 3)).toEqual({ kind: "continuation", prefix: "> " })
  })
})
