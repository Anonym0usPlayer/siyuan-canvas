import type { CanvasAiConfigInput } from "@/canvas/ai-protocol"
import { requestCanvasAiCompletion } from "@/canvas/ai-protocol"

/**
 * AI 构建画布：根据用户一句话主题，生成整张画布的卡片与连线。
 *
 * 与「AI 探索」不同，这里不依赖已有的选中节点，而是从零产出一棵
 * 结构化的主题树（根节点 -> 分支 -> 细节），再按层级排布成画布。
 */

export const AI_BUILD_DEFAULT_NODE_WIDTH = 260
export const AI_BUILD_DEFAULT_NODE_HEIGHT = 160
export const AI_BUILD_COLUMN_GAP = 160
export const AI_BUILD_ROW_GAP = 48
export const AI_BUILD_MAX_NODES = 24
export const AI_BUILD_MIN_NODES = 3

const AI_BUILD_TITLE_LIMIT = 120
const AI_BUILD_DETAIL_LIMIT = 300

export interface AiBuildSpecNode {
  id: string
  title: string
  detail: string
  parentId: string
}

export interface AiBuildSpecEdge {
  from: string
  to: string
  label: string
}

export interface AiBuildGraph {
  nodes: AiBuildSpecNode[]
  edges: AiBuildSpecEdge[]
}

export interface AiBuildPlacement {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface AiBuildLayout {
  placements: AiBuildPlacement[]
  width: number
  height: number
}

export interface AiBuildLayoutOptions {
  originX: number
  originY: number
  nodeWidth?: number
  nodeHeight?: number
  columnGap?: number
  rowGap?: number
}

export interface AiBuildPromptOptions {
  topic: string
  maxNodes?: number
  language?: "zh" | "en"
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function pickString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) {
      return value.trim()
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value)
    }
  }
  return ""
}

function truncate(value: string, limit: number): string {
  const trimmed = value.trim()
  if (trimmed.length <= limit) {
    return trimmed
  }
  return `${trimmed.slice(0, limit)}…`
}

/** 从 `### 标题\n说明` 形式的卡片正文里拆出标题与说明。 */
function splitCardContent(content: string): { title: string, detail: string } {
  const normalized = content.trim()
  const headingMatch = normalized.match(/^#{1,6}\s*(.+)$/m)
  if (!headingMatch) {
    return { title: normalized.split("\n")[0] || "", detail: "" }
  }
  const title = (headingMatch[1] || "").trim()
  const rest = normalized.slice(normalized.indexOf(headingMatch[0]) + headingMatch[0].length).trim()
  return { title, detail: rest }
}

function extractRawNodeList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) {
    return raw
  }
  const record = asRecord(raw)
  if (!record) {
    return []
  }
  for (const key of ["nodes", "cards", "items", "elements"]) {
    const value = record[key]
    if (Array.isArray(value)) {
      return value
    }
  }
  const data = asRecord(record.data)
  if (data) {
    for (const key of ["nodes", "cards", "items", "elements"]) {
      const value = data[key]
      if (Array.isArray(value)) {
        return value
      }
    }
  }
  return []
}

function extractRawEdgeList(raw: unknown): unknown[] {
  const record = asRecord(raw)
  if (!record) {
    return []
  }
  for (const key of ["edges", "links", "relations"]) {
    const value = record[key]
    if (Array.isArray(value)) {
      return value
    }
  }
  return []
}

/**
 * 把大模型的自由格式输出标准化成可排布的主题树。
 * 容错点：缺 id、id 重复、自引用、悬空 parentId、成环、超量节点、只给了卡片正文。
 */
export function normalizeAiBuildGraph(
  raw: unknown,
  options: { maxNodes?: number } = {},
): AiBuildGraph {
  const maxNodes = Math.max(1, Math.min(options.maxNodes ?? AI_BUILD_MAX_NODES, AI_BUILD_MAX_NODES))
  const rawNodes = extractRawNodeList(raw).slice(0, maxNodes)

  const nodes: AiBuildSpecNode[] = []
  const seenIds = new Set<string>()
  const idByIndex: string[] = []

  rawNodes.forEach((item, index) => {
    const record = asRecord(item)
    if (!record) {
      if (typeof item === "string" && item.trim()) {
        const { title, detail } = splitCardContent(item)
        const id = `n${index + 1}`
        seenIds.add(id)
        idByIndex.push(id)
        nodes.push({ id, title: truncate(title, AI_BUILD_TITLE_LIMIT), detail: truncate(detail, AI_BUILD_DETAIL_LIMIT), parentId: "" })
      }
      return
    }

    const rawTitle = pickString(record, ["title", "name", "label", "heading"])
    const rawDetail = pickString(record, ["detail", "description", "summary", "text", "content", "body"])
    const split = rawTitle ? { title: rawTitle, detail: rawDetail } : splitCardContent(rawDetail)
    const title = truncate(split.title, AI_BUILD_TITLE_LIMIT)
    if (!title) {
      return
    }
    const detail = truncate(split.detail || (rawTitle ? rawDetail : ""), AI_BUILD_DETAIL_LIMIT)

    let id = pickString(record, ["id", "key", "nodeId", "node_id"])
    if (!id || seenIds.has(id)) {
      id = `n${nodes.length + 1}`
      let suffix = 2
      while (seenIds.has(id)) {
        id = `n${nodes.length + 1}-${suffix}`
        suffix += 1
      }
    }
    seenIds.add(id)
    idByIndex.push(id)

    nodes.push({
      id,
      title,
      detail,
      parentId: pickString(record, ["parentId", "parent_id", "parent", "from", "source"]),
    })
  })

  if (!nodes.length) {
    return { nodes: [], edges: [] }
  }

  const idSet = new Set(nodes.map(node => node.id))

  // parentId 只允许指向真实存在的其他节点；成环时断开该边，保节点不保环。
  for (const node of nodes) {
    if (!node.parentId || node.parentId === node.id || !idSet.has(node.parentId)) {
      node.parentId = ""
      continue
    }
    const visited = new Set<string>([node.id])
    let cursor = node.parentId
    while (cursor) {
      if (visited.has(cursor)) {
        node.parentId = ""
        break
      }
      visited.add(cursor)
      cursor = nodes.find(candidate => candidate.id === cursor)?.parentId || ""
    }
  }

  const edges: AiBuildSpecEdge[] = []
  const edgeKeys = new Set<string>()
  const pushEdge = (from: string, to: string, label = "") => {
    if (!from || !to || from === to || !idSet.has(from) || !idSet.has(to)) {
      return
    }
    const key = `${from}->${to}`
    if (edgeKeys.has(key)) {
      return
    }
    edgeKeys.add(key)
    edges.push({ from, to, label: truncate(label, 60) })
  }

  for (const node of nodes) {
    if (node.parentId) {
      pushEdge(node.parentId, node.id)
    }
  }

  for (const item of extractRawEdgeList(raw)) {
    const record = asRecord(item)
    if (!record) {
      continue
    }
    const from = pickString(record, ["from", "source", "parent", "parentId"])
    const to = pickString(record, ["to", "target", "child", "childId"])
    pushEdge(from, to, pickString(record, ["label", "text", "title"]))
  }

  return { nodes, edges }
}

/**
 * 按层级（BFS 深度）把主题树排成多列，每列内部垂直排列并整体居中。
 */
export function layoutAiBuildGraph(
  graph: AiBuildGraph,
  options: AiBuildLayoutOptions,
): AiBuildLayout {
  const nodeWidth = options.nodeWidth ?? AI_BUILD_DEFAULT_NODE_WIDTH
  const nodeHeight = options.nodeHeight ?? AI_BUILD_DEFAULT_NODE_HEIGHT
  const columnGap = options.columnGap ?? AI_BUILD_COLUMN_GAP
  const rowGap = options.rowGap ?? AI_BUILD_ROW_GAP

  const idSet = new Set(graph.nodes.map(node => node.id))
  const childrenByParent = new Map<string, AiBuildSpecNode[]>()
  const roots: AiBuildSpecNode[] = []

  for (const node of graph.nodes) {
    if (node.parentId && idSet.has(node.parentId)) {
      const siblings = childrenByParent.get(node.parentId) || []
      siblings.push(node)
      childrenByParent.set(node.parentId, siblings)
    }
    else {
      roots.push(node)
    }
  }

  // BFS 计算深度：未被任何边指到的孤立节点同样作为根处理。
  const depthById = new Map<string, number>()
  const columns: AiBuildSpecNode[][] = []
  const queue: Array<{ node: AiBuildSpecNode, depth: number }> = roots.map(node => ({ node, depth: 0 }))

  while (queue.length) {
    const { node, depth } = queue.shift()!
    if (depthById.has(node.id)) {
      continue
    }
    depthById.set(node.id, depth)
    columns[depth] = columns[depth] || []
    columns[depth].push(node)
    for (const child of childrenByParent.get(node.id) || []) {
      if (!depthById.has(child.id)) {
        queue.push({ node: child, depth: depth + 1 })
      }
    }
  }

  // 兜底：理论上不会留下未访问节点，但成环残留时也要出现在画布上。
  for (const node of graph.nodes) {
    if (!depthById.has(node.id)) {
      depthById.set(node.id, 0)
      columns[0] = columns[0] || []
      columns[0].push(node)
    }
  }

  const filledColumns = columns.filter(Boolean)
  const columnHeights = filledColumns.map(column => column.length * nodeHeight + Math.max(0, column.length - 1) * rowGap)
  const maxColumnHeight = columnHeights.length ? Math.max(...columnHeights) : 0

  const placements: AiBuildPlacement[] = []
  filledColumns.forEach((column, columnIndex) => {
    const columnHeight = columnHeights[columnIndex]
    const startY = options.originY + (maxColumnHeight - columnHeight) / 2
    column.forEach((node, rowIndex) => {
      placements.push({
        id: node.id,
        x: options.originX + columnIndex * (nodeWidth + columnGap),
        y: startY + rowIndex * (nodeHeight + rowGap),
        width: nodeWidth,
        height: nodeHeight,
      })
    })
  })

  const width = filledColumns.length
    ? filledColumns.length * nodeWidth + (filledColumns.length - 1) * columnGap
    : 0

  return {
    placements,
    width,
    height: maxColumnHeight,
  }
}

/** 卡片正文统一为「三级标题 + 说明」，与 AI 探索的卡片格式保持一致。 */
export function aiBuildCardText(node: Pick<AiBuildSpecNode, "title" | "detail">): string {
  const detail = node.detail.trim()
  return detail ? `### ${node.title}\n\n${detail}` : `### ${node.title}`
}

export function buildAiBuildPrompts(options: AiBuildPromptOptions): { system: string, user: string } {
  const maxNodes = Math.max(AI_BUILD_MIN_NODES, Math.min(options.maxNodes ?? 12, AI_BUILD_MAX_NODES))
  const language = options.language ?? "zh"
  const languageLine = language === "en"
    ? "All titles and details must be written in English."
    : "所有标题与说明必须使用简体中文。"

  const system = `你是一个画布结构设计助手。用户会给出一个主题，你需要把它拆解成一张有层次的思维画布。
${languageLine}

输出必须是合法 JSON，不要包含任何多余文字、解释或 Markdown 代码块，格式严格如下：
{
  "nodes": [
    { "id": "n1", "title": "根主题", "detail": "一句话概述", "parentId": "" },
    { "id": "n2", "title": "分支一", "detail": "该分支的核心要点", "parentId": "n1" }
  ]
}

结构约束：
1. 第一个节点必须是根节点，parentId 为空字符串；其余节点的 parentId 必须指向已存在的节点 id，形成一棵树，禁止成环。
2. 节点总数在 ${AI_BUILD_MIN_NODES} 到 ${maxNodes} 个之间，优先保证层次清晰而不是堆砌数量。
3. 层级控制在 2 到 3 层；同一父节点下的分支数量不超过 5 个。
4. title 不超过 24 个字，是一个名词性短语；detail 不超过 80 字，说明要点或下一步，不要重复标题。
5. id 使用 n1、n2、n3 这样连续的短标识。`

  const user = `主题：${options.topic.trim()}

请围绕该主题生成一张思维画布（${AI_BUILD_MIN_NODES}-${maxNodes} 个节点），拆解出关键分支与要点。只输出 JSON。`

  return { system, user }
}

export interface AiBuildRequestOptions {
  topic: string
  apiConfig: CanvasAiConfigInput
  maxNodes?: number
  language?: "zh" | "en"
  signal?: AbortSignal
}

/** 调用原生 AI（或用户配置的直连供应商）生成一张画布的结构。 */
export async function requestAiBuild(options: AiBuildRequestOptions): Promise<AiBuildGraph> {
  const topic = options.topic.trim()
  if (!topic) {
    throw new Error("请输入想要构建的画布主题")
  }

  const { system, user } = buildAiBuildPrompts({
    topic,
    maxNodes: options.maxNodes,
    language: options.language,
  })

  const content = await requestCanvasAiCompletion(options.apiConfig, {
    system,
    user,
    temperature: 0.6,
    maxTokens: 2048,
    json: true,
    signal: options.signal,
  })

  const cleaned = content.trim().replace(/^```json\s*/i, "").replace(/```$/, "").trim()

  let parsed: unknown = null
  try {
    parsed = JSON.parse(cleaned)
  }
  catch {
    // 模型偶尔会带上前后缀说明，退化到截取第一个 { 到最后一个 }。
    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}")
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(cleaned.slice(start, end + 1))
      }
      catch {
        parsed = null
      }
    }
  }

  const graph = normalizeAiBuildGraph(parsed, { maxNodes: options.maxNodes })
  if (!graph.nodes.length) {
    throw new Error("大模型没有返回可用的画布结构")
  }
  return graph
}
