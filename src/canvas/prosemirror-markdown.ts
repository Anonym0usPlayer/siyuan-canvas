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

// 默认序列化器把无序列表输出成 `*`，这里统一用 `-`，避免用户原文件在每次编辑后被来回改写
const canvasMarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state, node) {
      state.renderList(node, "  ", () => "- ")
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

/** 判断两段 Markdown 在「编辑后写回」意义下是否等价，避免无改动也触发保存。 */
export function isSameMarkdown(left: string, right: string): boolean {
  return docToMarkdown(markdownToDoc(left)) === docToMarkdown(markdownToDoc(right))
}
