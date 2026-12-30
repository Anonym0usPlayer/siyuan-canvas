import { describe, expect, it } from "vitest"
import {
  canvasMarkdownSchema,
  docToMarkdown,
  findUnsupportedMarkdownSyntax,
  isSameMarkdown,
  markdownToDoc,
} from "@/canvas/prosemirror-markdown"

describe("prosemirror-markdown", () => {
  it("parses common markdown blocks into prosemirror nodes", () => {
    const doc = markdownToDoc("# 标题\n\n正文 **粗体** 与 `代码`\n\n- 项目一\n- 项目二\n\n> 引用")

    expect(doc.childCount).toBe(4)
    expect(doc.child(0).type.name).toBe("heading")
    expect(doc.child(0).attrs.level).toBe(1)
    expect(doc.child(2).type.name).toBe("bullet_list")
    expect(doc.child(3).type.name).toBe("blockquote")
  })

  it("keeps a single empty paragraph for empty text so the editor can be typed into", () => {
    const doc = markdownToDoc("")

    expect(doc.childCount).toBe(1)
    expect(doc.firstChild?.type).toBe(canvasMarkdownSchema.nodes.paragraph)
    expect(docToMarkdown(doc)).toBe("")
  })

  it("serializes unordered lists back with a dash marker", () => {
    const markdown = docToMarkdown(markdownToDoc("* 项目一\n* 项目二"))

    expect(markdown).toBe("- 项目一\n- 项目二")
  })

  it("collapses extra blank lines and trims the serialized output", () => {
    const markdown = docToMarkdown(markdownToDoc("段落一\n\n\n\n段落二"))

    expect(markdown).toBe("段落一\n\n段落二")
  })

  it("新建的列表按紧凑格式输出，条目之间不插空行", () => {
    const doc = markdownToDoc("- 项目一\n\n- 项目二")
    const list = doc.child(0)
    const loose = list.type.create({ ...list.attrs, tight: false }, list.content)

    expect(docToMarkdown(canvasMarkdownSchema.nodes.doc.create(null, [loose]))).toBe("- 项目一\n- 项目二")
  })

  it("条目里有多段内容的松散列表保持原有空行", () => {
    const markdown = docToMarkdown(markdownToDoc("- 项目一\n\n  第二段\n\n- 项目二"))

    expect(markdown).toBe("- 项目一\n\n  第二段\n\n- 项目二")
  })

  it("识别富文本编辑器无法无损表达的 GFM 语法", () => {
    expect(findUnsupportedMarkdownSyntax("| A | B |\n| --- | --- |\n| 1 | 2 |")).toEqual(["table"])
    expect(findUnsupportedMarkdownSyntax("- [ ] 待办")).toEqual(["task-list"])
    expect(findUnsupportedMarkdownSyntax("引用[^1]\n\n[^1]: 正文")).toEqual(["footnote"])
    expect(findUnsupportedMarkdownSyntax("~~删掉~~")).toEqual(["strikethrough"])
    expect(findUnsupportedMarkdownSyntax("<div>块</div>")).toEqual(["html-block"])
    expect(findUnsupportedMarkdownSyntax("普通正文\n\n- 列表\n\n# 标题")).toEqual([])
    expect(findUnsupportedMarkdownSyntax("```\n| A | B |\n| --- | --- |\n```")).toEqual([])
  })

  it("treats equivalent markdown as unchanged and different text as changed", () => {
    expect(isSameMarkdown("- 项目一", "* 项目一")).toBe(true)
    expect(isSameMarkdown("原文", "改过的内容")).toBe(false)
  })
})
