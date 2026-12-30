import type { Node as ProseMirrorNode } from "prosemirror-model"
import { defaultMarkdownParser, defaultMarkdownSerializer, MarkdownSerializer } from "prosemirror-markdown"

/**
 * ProseMirror 与画布卡片共用的 Markdown schema。
 *
 * 直接复用 prosemirror-markdown 的 CommonMark 子集（heading / paragraph / 列表 / 引用 /
 * 代码块 / 强调 / 行内代码 / 链接 / 图片 / 分隔线），与画布展示态支持的安全子集基本重合，
 * 这样「编辑所见」和「展示所得」不会出现两套语法。
 */
export const canvasMarkdownSchema = defaultMarkdownParser.schema

/**
 * 判断列表是否该按紧凑格式输出：条目里只有一个段落就算紧凑。
 *
 * 编辑器里新敲出来的列表节点 `attrs.tight` 恒为 false（schema 默认值），若照搬会在每个条目
 * 之间写出空行，既和画布里的视觉间距不一致，也会让每次编辑都改动用户文件的排版。
 */
function isTightList(node: ProseMirrorNode): boolean {
  let tight = node.childCount > 0
  node.forEach((item) => {
    if (item.childCount > 1) {
      tight = false
    }
  })
  return tight
}

/** 生成一个只改 tight 属性的浅拷贝节点，交给默认序列化器按紧凑/松散输出。 */
function withTightness(node: ProseMirrorNode): ProseMirrorNode {
  const tight = isTightList(node)
  if (node.attrs.tight === tight) {
    return node
  }
  return node.type.create({ ...node.attrs, tight }, node.content, node.marks)
}

// 默认序列化器把无序列表输出成 `*`，这里统一用 `-`，避免用户原文件在每次编辑后被来回改写
const canvasMarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state, node) {
      state.renderList(withTightness(node), "  ", () => "- ")
    },
    ordered_list(state, node) {
      defaultMarkdownSerializer.nodes.ordered_list(state, withTightness(node))
    },
  },
  defaultMarkdownSerializer.marks,
)

/** 把卡片文本（Markdown 源码）解析成 ProseMirror 文档，空文本得到单个空段落。 */
export function markdownToDoc(markdown: string): ProseMirrorNode {
  const source = String(markdown ?? "").replace(/\r\n?/g, "\n")
  const doc = defaultMarkdownParser.parse(source)
  if (doc.childCount > 0) {
    return doc
  }
  const paragraph = canvasMarkdownSchema.nodes.paragraph.createAndFill()
  return canvasMarkdownSchema.nodes.doc.createAndFill(null, paragraph ? [paragraph] : []) ?? doc
}

/** 把 ProseMirror 文档序列化回 Markdown，压缩多余空行并去掉首尾空白。 */
export function docToMarkdown(doc: ProseMirrorNode): string {
  return canvasMarkdownSerializer.serialize(doc).replace(/\n{3,}/g, "\n\n").trim()
}

const UNSUPPORTED_PATTERNS: Array<[string, RegExp]> = [
  // 表格：表头行 + 分隔行
  ["table", /^\s*\|.+\|\s*$[\s\S]*?^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)+\|?\s*$/m],
  // 任务列表
  ["task-list", /^\s*[-*+]\s+\[[ xX]\]\s+/m],
  // 脚注引用与定义
  ["footnote", /\[\^[^\]\s]+\]/],
  // GFM 删除线
  ["strikethrough", /~~[^~\n]+~~/],
  // 块级 HTML：CommonMark 编辑器里会被当成纯文本转义
  ["html-block", /^\s*<(?:div|table|section|details|summary|figure|iframe|video|audio|svg|style|script|br|hr)\b/im],
]

/**
 * 判断一段卡片文本里是否含有 ProseMirror 编辑器无法无损表达的 GFM 语法。
 *
 * 卡片的展示态走 marked（支持表格、任务列表、脚注、删除线），而编辑器 schema 只覆盖
 * CommonMark 子集；这类内容一旦在富文本里被重新序列化就会被破坏（表格塌成一行、
 * 任务列表变成普通列表、脚注被当成链接），因此需要退回源码编辑。
 */
export function findUnsupportedMarkdownSyntax(markdown: string): string[] {
  const source = String(markdown ?? "")
  if (!source.trim()) {
    return []
  }
  // 代码块里的内容不参与判断，避免把示例代码误判成不支持的语法
  const stripped = source.replace(/^```[\s\S]*?^```/gm, "")
  return UNSUPPORTED_PATTERNS.filter(([, pattern]) => pattern.test(stripped)).map(([name]) => name)
}

/** 判断两段 Markdown 在「编辑后写回」意义下是否等价，避免无改动也触发保存。 */
export function isSameMarkdown(left: string, right: string): boolean {
  return docToMarkdown(markdownToDoc(left)) === docToMarkdown(markdownToDoc(right))
}
