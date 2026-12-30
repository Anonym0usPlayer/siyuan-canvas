import { describe, expect, it } from "vitest"

import {
  insertMarkdownBlockAfter,
  joinMarkdownBlocks,
  replaceMarkdownBlock,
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
