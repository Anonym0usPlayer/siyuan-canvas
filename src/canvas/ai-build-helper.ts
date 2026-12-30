import type { CanvasAiConfigInput } from "@/canvas/ai-protocol"
import type { CanvasSide } from "@/canvas/types"
import { requestCanvasAiCompletion } from "@/canvas/ai-protocol"
import { CANVAS_GRID_UNIT, snapCanvasGrid } from "@/canvas/grid"

/**
 * AI 构建画布：根据用户一句话主题，生成整张画布的卡片与连线。
 *
 * 与「AI 探索」不同，这里不依赖已有的选中节点，而是从零产出一棵
 * 结构化的主题树（根节点 -> 分支 -> 细节），再按层级排布成画布。
 */

export const AI_BUILD_DEFAULT_NODE_WIDTH = 264
export const AI_BUILD_DEFAULT_NODE_HEIGHT = 176
export const AI_BUILD_COLUMN_GAP = 154
export const AI_BUILD_ROW_GAP = 44
export const AI_BUILD_MAX_NODES = 24
export const AI_BUILD_MIN_NODES = 3
/** 自动估算高度时的上下限，避免长说明撑破版面或空卡片过矮。 */
export const AI_BUILD_NODE_MIN_HEIGHT = 132
export const AI_BUILD_NODE_MAX_HEIGHT = 340
/** 分组矩形相对成员包围盒的外扩距离。 */
export const AI_BUILD_GROUP_PADDING = 44
export const AI_BUILD_GROUP_MIN_WIDTH = 286
export const AI_BUILD_GROUP_MIN_HEIGHT = 198
/** 允许的层级深度与同父分支数，超出只告警、不阻断。 */
export const AI_BUILD_MAX_DEPTH = 3
export const AI_BUILD_MAX_SIBLINGS = 5
/** JSON Canvas 的强调色取值（1-6）。 */
export const AI_BUILD_NODE_COLORS = ["1", "2", "3", "4", "5", "6"] as const

const AI_BUILD_TITLE_LIMIT = 120
const AI_BUILD_DETAIL_LIMIT = 300

export interface AiBuildSpecNode {
  id: string
  title: string
  detail: string
  parentId: string
  /** JSON Canvas 强调色 1-6；空字符串表示不强调。 */
  color?: string
}

export interface AiBuildSpecEdge {
  from: string
  to: string
  label: string
  fromSide?: CanvasSide
  toSide?: CanvasSide
}

export interface AiBuildSpecGroup {
  label: string
  memberIds: string[]
}

export interface AiBuildGraph {
  nodes: AiBuildSpecNode[]
  edges: AiBuildSpecEdge[]
  groups: AiBuildSpecGroup[]
  /** 自检修环后仍存在的结构告警，便于调用方决定是否提示用户。 */
  issues?: AiBuildIssue[]
}

export interface AiBuildPlacement {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface AiBuildGroupBox {
  label: string
  memberIds: string[]
  x: number
  y: number
  width: number
  height: number
}

export interface AiBuildLayout {
  placements: AiBuildPlacement[]
  groups: AiBuildGroupBox[]
  width: number
  height: number
}

export interface AiBuildLayoutOptions {
  originX: number
  originY: number
  nodeWidth?: number
  /** 固定高度；不传则按说明文字长度自动估算。 */
  nodeHeight?: number
  columnGap?: number
  rowGap?: number
  /** columns 为分层多列（默认），radial 为以根节点为中心的放射布局。 */
  mode?: "columns" | "radial"
}

export type AiBuildIssueLevel = "error" | "warning"

export interface AiBuildIssue {
  code: string
  level: AiBuildIssueLevel
  message: string
  fixable: boolean
  nodeId?: string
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

const CANVAS_SIDES = new Set<string>(["bottom", "left", "right", "top"])

// JSON Canvas 调色板：1 红、2 橙、3 黄、4 绿、5 青、6 紫。
const COLOR_ALIASES: Record<string, string> = {
  red: "1",
  orange: "2",
  yellow: "3",
  amber: "3",
  green: "4",
  cyan: "5",
  teal: "5",
  blue: "5",
  purple: "6",
  violet: "6",
  accent: "1",
  gray: "",
  grey: "",
  none: "",
  neutral: "",
}

/** 把模型给的颜色收敛到 JSON Canvas 的 1-6，非法值一律丢弃。 */
export function normalizeAiBuildColor(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const text = String(Math.trunc(value))
    return (AI_BUILD_NODE_COLORS as readonly string[]).includes(text) ? text : ""
  }
  if (typeof value !== "string") {
    return ""
  }
  const text = value.trim().toLowerCase()
  if (!text) {
    return ""
  }
  if ((AI_BUILD_NODE_COLORS as readonly string[]).includes(text)) {
    return text
  }
  if (text in COLOR_ALIASES) {
    return COLOR_ALIASES[text]
  }
  return ""
}

function normalizeAiBuildSide(value: unknown): CanvasSide | undefined {
  if (typeof value !== "string") {
    return undefined
  }
  const text = value.trim().toLowerCase()
  return CANVAS_SIDES.has(text) ? text as CanvasSide : undefined
}

function extractRawGroupList(raw: unknown): unknown[] {
  const record = asRecord(raw)
  if (!record) {
    return []
  }
  for (const key of ["groups", "sections", "containers"]) {
    const value = record[key]
    if (Array.isArray(value)) {
      return value
    }
  }
  return []
}

function pickStringList(record: Record<string, unknown>, keys: string[]): string[] {
  for (const key of keys) {
    const value = record[key]
    if (Array.isArray(value)) {
      return value
        .map(item => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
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

    const color = normalizeAiBuildColor(record.color ?? record.accent ?? record.tone)

    nodes.push({
      id,
      title,
      detail,
      parentId: pickString(record, ["parentId", "parent_id", "parent", "from", "source"]),
      ...(color ? { color } : {}),
    })
  })

  if (!nodes.length) {
    return { nodes: [], edges: [], groups: [] }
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
  const edgeByKey = new Map<string, AiBuildSpecEdge>()
  const pushEdge = (
    from: string,
    to: string,
    label = "",
    fromSide?: CanvasSide,
    toSide?: CanvasSide,
  ) => {
    if (!from || !to || from === to || !idSet.has(from) || !idSet.has(to)) {
      return
    }
    const key = `${from}->${to}`
    const existing = edgeByKey.get(key)
    // 父子连线先入队，模型又给同一对节点补了标签/方向时，补齐已有边而不是整条丢弃。
    if (existing) {
      if (!existing.label && label) {
        existing.label = truncate(label, 60)
      }
      if (!existing.fromSide && fromSide) {
        existing.fromSide = fromSide
      }
      if (!existing.toSide && toSide) {
        existing.toSide = toSide
      }
      return
    }
    const edge: AiBuildSpecEdge = {
      from,
      to,
      label: truncate(label, 60),
      ...(fromSide ? { fromSide } : {}),
      ...(toSide ? { toSide } : {}),
    }
    edgeByKey.set(key, edge)
    edges.push(edge)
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
    pushEdge(
      from,
      to,
      pickString(record, ["label", "text", "title"]),
      normalizeAiBuildSide(record.fromSide ?? record.from_side ?? record.sourceSide),
      normalizeAiBuildSide(record.toSide ?? record.to_side ?? record.targetSide),
    )
  }

  const groups: AiBuildSpecGroup[] = []
  for (const item of extractRawGroupList(raw)) {
    const record = asRecord(item)
    if (!record) {
      continue
    }
    const label = pickString(record, ["label", "title", "name", "heading"])
    const memberIds = pickStringList(record, ["nodeIds", "node_ids", "members", "ids", "nodes", "children"])
      .filter(id => idSet.has(id))
    if (memberIds.length < 2) {
      continue
    }
    groups.push({ label: truncate(label || "分组", 40), memberIds: [...new Set(memberIds)].slice(0, 12) })
  }

  return { nodes, edges, groups }
}

/** 按说明文字长度估算卡片高度；空说明时正好等于默认高度。 */
export function estimateAiBuildNodeHeight(
  node: Pick<AiBuildSpecNode, "detail">,
  width: number = AI_BUILD_DEFAULT_NODE_WIDTH,
): number {
  const charsPerLine = Math.max(8, Math.floor((width - 40) / 15))
  const lines = Math.max(1, Math.ceil(node.detail.trim().length / charsPerLine))
  // 行高 22px 即网格单位，保证 AI 生成的卡片高度也是整格
  const height = AI_BUILD_DEFAULT_NODE_HEIGHT + Math.max(0, lines - 2) * CANVAS_GRID_UNIT
  return Math.min(AI_BUILD_NODE_MAX_HEIGHT, Math.max(AI_BUILD_NODE_MIN_HEIGHT, height))
}

/** 计算每个节点到根的深度，供分层/放射布局与校验共用。 */
function computeAiBuildDepths(graph: AiBuildGraph): Map<string, number> {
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

  const depthById = new Map<string, number>()
  const queue = roots.map(node => ({ node, depth: 0 }))

  while (queue.length) {
    const { node, depth } = queue.shift()!
    if (depthById.has(node.id)) {
      continue
    }
    depthById.set(node.id, depth)
    for (const child of childrenByParent.get(node.id) || []) {
      if (!depthById.has(child.id)) {
        queue.push({ node: child, depth: depth + 1 })
      }
    }
  }

  // 兜底：成环残留的节点没有入边，按根处理，保证一定出现在画布上。
  for (const node of graph.nodes) {
    if (!depthById.has(node.id)) {
      depthById.set(node.id, 0)
    }
  }

  return depthById
}

/** 把成员节点的包围盒外扩成一条分组矩形。 */
export function computeAiBuildGroupBoxes(
  graph: AiBuildGraph,
  placements: AiBuildPlacement[],
  padding: number = AI_BUILD_GROUP_PADDING,
): AiBuildGroupBox[] {
  if (!graph.groups.length) {
    return []
  }
  const placementById = new Map(placements.map(item => [item.id, item]))
  const boxes: AiBuildGroupBox[] = []

  for (const group of graph.groups) {
    const members = group.memberIds
      .map(id => placementById.get(id))
      .filter((item): item is AiBuildPlacement => Boolean(item))
    if (members.length < 2) {
      continue
    }

    const left = Math.min(...members.map(item => item.x)) - padding
    const top = Math.min(...members.map(item => item.y)) - padding
    const right = Math.max(...members.map(item => item.x + item.width)) + padding
    const bottom = Math.max(...members.map(item => item.y + item.height)) + padding

    boxes.push({
      label: group.label,
      memberIds: members.map(item => item.id),
      x: left,
      y: top,
      width: Math.max(AI_BUILD_GROUP_MIN_WIDTH, right - left),
      height: Math.max(AI_BUILD_GROUP_MIN_HEIGHT, bottom - top),
    })
  }

  return boxes
}

function layoutAiBuildColumns(
  graph: AiBuildGraph,
  options: AiBuildLayoutOptions,
  nodeWidth: number,
  heightOf: (node: AiBuildSpecNode) => number,
): AiBuildPlacement[] {
  const columnGap = options.columnGap ?? AI_BUILD_COLUMN_GAP
  const rowGap = options.rowGap ?? AI_BUILD_ROW_GAP
  const depthById = computeAiBuildDepths(graph)

  const columns: AiBuildSpecNode[][] = []
  for (const node of graph.nodes) {
    const depth = depthById.get(node.id) ?? 0
    columns[depth] = columns[depth] || []
    columns[depth].push(node)
  }

  const filledColumns = columns.filter(Boolean)
  const columnHeights = filledColumns.map(column =>
    column.reduce((sum, node, index) => sum + heightOf(node) + (index ? rowGap : 0), 0),
  )
  const maxColumnHeight = columnHeights.length ? Math.max(...columnHeights) : 0

  const placements: AiBuildPlacement[] = []
  filledColumns.forEach((column, columnIndex) => {
    let cursorY = options.originY + (maxColumnHeight - columnHeights[columnIndex]) / 2
    column.forEach((node) => {
      const height = heightOf(node)
      placements.push({
        id: node.id,
        x: options.originX + columnIndex * (nodeWidth + columnGap),
        y: cursorY,
        width: nodeWidth,
        height,
      })
      cursorY += height + rowGap
    })
  })

  return placements
}

function layoutAiBuildRadial(
  graph: AiBuildGraph,
  options: AiBuildLayoutOptions,
  nodeWidth: number,
  heightOf: (node: AiBuildSpecNode) => number,
): AiBuildPlacement[] {
  const columnGap = options.columnGap ?? AI_BUILD_COLUMN_GAP
  const rowGap = options.rowGap ?? AI_BUILD_ROW_GAP
  const depthById = computeAiBuildDepths(graph)

  const byDepth = new Map<number, AiBuildSpecNode[]>()
  for (const node of graph.nodes) {
    const depth = depthById.get(node.id) ?? 0
    const list = byDepth.get(depth) || []
    list.push(node)
    byDepth.set(depth, list)
  }

  const depths = [...byDepth.keys()].sort((a, b) => a - b)
  const centerNodes = byDepth.get(0) || []
  const centerHeight = centerNodes.reduce((sum, node, index) => sum + heightOf(node) + (index ? rowGap : 0), 0)

  const placements: AiBuildPlacement[] = []
  let cursorY = options.originY
  for (const node of centerNodes) {
    const height = heightOf(node)
    placements.push({ id: node.id, x: options.originX, y: cursorY, width: nodeWidth, height })
    cursorY += height + rowGap
  }

  const centerX = options.originX + nodeWidth / 2
  const centerY = options.originY + (centerHeight || 0) / 2

  for (const depth of depths) {
    if (depth === 0) {
      continue
    }
    const ring = byDepth.get(depth) || []
    // 取整避免浮点误差让同环卡片到中心的距离在四舍五入后分成两个值
    const radius = Math.round(depth * (nodeWidth + columnGap) * 0.75)
    ring.forEach((node, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(1, ring.length)
      const height = heightOf(node)
      placements.push({
        id: node.id,
        x: centerX + radius * Math.cos(angle) - nodeWidth / 2,
        y: centerY + radius * Math.sin(angle) - height / 2,
        width: nodeWidth,
        height,
      })
    })
  }

  return placements
}

function snapAiBuildBox<T extends { x: number, y: number, width: number, height: number }>(box: T): T {
  return {
    ...box,
    x: snapCanvasGrid(box.x),
    y: snapCanvasGrid(box.y),
  }
}

/**
 * 把主题树排布成画布坐标。
 * - columns（默认）：按 BFS 深度分列，列内顺序堆叠并整体居中；
 * - radial：根节点在左侧中轴，其余按深度分环，适合放射型关系图。
 * 卡片高度默认按说明长度估算，因此长说明不会再互相压盖。
 */
export function layoutAiBuildGraph(
  graph: AiBuildGraph,
  options: AiBuildLayoutOptions,
): AiBuildLayout {
  const nodeWidth = options.nodeWidth ?? AI_BUILD_DEFAULT_NODE_WIDTH
  const heightOf = (node: AiBuildSpecNode) => options.nodeHeight ?? estimateAiBuildNodeHeight(node, nodeWidth)

  if (!graph.nodes.length) {
    return { placements: [], groups: [], width: 0, height: 0 }
  }

  const rawPlacements = (options.mode ?? "columns") === "radial"
    ? layoutAiBuildRadial(graph, options, nodeWidth, heightOf)
    : layoutAiBuildColumns(graph, options, nodeWidth, heightOf)

  // 卡片坐标与尺寸都吸附到 22px 网格，生成出来的画布边框才会压在背景圆点上
  const placements = rawPlacements.map(item => snapAiBuildBox(item))

  const groups = computeAiBuildGroupBoxes(graph, placements).map(item => snapAiBuildBox(item))

  const right = Math.max(
    ...placements.map(item => item.x + item.width),
    ...groups.map(item => item.x + item.width),
  )
  const bottom = Math.max(
    ...placements.map(item => item.y + item.height),
    ...groups.map(item => item.y + item.height),
  )

  return {
    placements,
    groups,
    width: right - options.originX,
    height: bottom - options.originY,
  }
}

/** 卡片正文统一为「三级标题 + 说明」，与 AI 探索的卡片格式保持一致。 */
export function aiBuildCardText(node: Pick<AiBuildSpecNode, "title" | "detail">): string {
  const detail = node.detail.trim()
  return detail ? `### ${node.title}\n\n${detail}` : `### ${node.title}`
}

/**
 * 结构校验：只报告"能被模型改好"的问题，供自修轮次使用。
 * 机械性问题（缺 id、悬空引用、成环）已在 normalize 阶段修掉，这里不再重复。
 */
export function validateAiBuildGraph(
  graph: AiBuildGraph,
  options: { maxNodes?: number } = {},
): AiBuildIssue[] {
  const issues: AiBuildIssue[] = []
  const maxNodes = Math.max(1, Math.min(options.maxNodes ?? AI_BUILD_MAX_NODES, AI_BUILD_MAX_NODES))

  if (!graph.nodes.length) {
    return [{ code: "empty", level: "error", message: "没有生成任何节点", fixable: true }]
  }

  const idSet = new Set(graph.nodes.map(node => node.id))

  if (graph.nodes.length < AI_BUILD_MIN_NODES) {
    issues.push({
      code: "too-few-nodes",
      level: "warning",
      message: `只有 ${graph.nodes.length} 个节点，至少需要 ${AI_BUILD_MIN_NODES} 个`,
      fixable: true,
    })
  }
  if (graph.nodes.length > maxNodes) {
    issues.push({
      code: "too-many-nodes",
      level: "warning",
      message: `共 ${graph.nodes.length} 个节点，超过上限 ${maxNodes} 个`,
      fixable: true,
    })
  }

  for (const node of graph.nodes) {
    if (!node.title.trim()) {
      issues.push({ code: "title-missing", level: "error", message: `节点 ${node.id} 缺少标题`, fixable: true, nodeId: node.id })
    }
    else if ([...node.title].length > 24) {
      issues.push({ code: "title-too-long", level: "warning", message: `节点 ${node.id} 的标题超过 24 字`, fixable: true, nodeId: node.id })
    }
    if ([...node.detail].length > 80) {
      issues.push({ code: "detail-too-long", level: "warning", message: `节点 ${node.id} 的说明超过 80 字`, fixable: true, nodeId: node.id })
    }
    if (node.parentId && !idSet.has(node.parentId)) {
      issues.push({ code: "dangling-parent", level: "error", message: `节点 ${node.id} 的 parentId 指向不存在的节点 ${node.parentId}`, fixable: true, nodeId: node.id })
    }
  }

  const rootCount = graph.nodes.filter(node => !node.parentId).length
  if (rootCount === 0) {
    issues.push({ code: "no-root", level: "error", message: "没有根节点（parentId 全都不为空）", fixable: true })
  }

  const depthById = computeAiBuildDepths(graph)
  const maxDepth = Math.max(...depthById.values())
  if (maxDepth > AI_BUILD_MAX_DEPTH) {
    issues.push({
      code: "too-deep",
      level: "warning",
      message: `层级达到 ${maxDepth} 层，建议控制在 ${AI_BUILD_MAX_DEPTH} 层以内`,
      fixable: true,
    })
  }

  const siblingsByParent = new Map<string, number>()
  for (const node of graph.nodes) {
    if (!node.parentId) {
      continue
    }
    siblingsByParent.set(node.parentId, (siblingsByParent.get(node.parentId) || 0) + 1)
  }
  for (const [parentId, count] of siblingsByParent) {
    if (count > AI_BUILD_MAX_SIBLINGS) {
      issues.push({
        code: "too-many-siblings",
        level: "warning",
        message: `节点 ${parentId} 下有 ${count} 个分支，建议不超过 ${AI_BUILD_MAX_SIBLINGS} 个`,
        fixable: true,
        nodeId: parentId,
      })
    }
  }

  for (const group of graph.groups) {
    const unknown = group.memberIds.filter(id => !idSet.has(id))
    if (unknown.length) {
      issues.push({
        code: "group-unknown-member",
        level: "error",
        message: `分组「${group.label}」引用了不存在的节点：${unknown.join("、")}`,
        fixable: true,
      })
    }
    const known = group.memberIds.filter(id => idSet.has(id))
    if (known.length > 0 && known.length < 2) {
      issues.push({
        code: "group-too-small",
        level: "warning",
        message: `分组「${group.label}」少于 2 个成员，不会生成分组框`,
        fixable: true,
      })
    }
  }

  for (const edge of graph.edges) {
    if (!idSet.has(edge.from) || !idSet.has(edge.to)) {
      issues.push({
        code: "edge-unknown-node",
        level: "error",
        message: `连线 ${edge.from} → ${edge.to} 指向不存在的节点`,
        fixable: true,
      })
    }
  }

  return issues
}

export function buildAiBuildPrompts(options: AiBuildPromptOptions): { system: string, user: string } {
  const maxNodes = Math.max(AI_BUILD_MIN_NODES, Math.min(options.maxNodes ?? 12, AI_BUILD_MAX_NODES))
  const language = options.language ?? "zh"
  const languageLine = language === "en"
    ? "All titles and details must be written in English."
    : "所有标题与说明必须使用简体中文。"

  const system = `你是一个画布结构设计助手。用户会给出一个主题，你需要把它拆解成一张有层次的画布。
${languageLine}

输出必须是合法 JSON，不要包含任何多余文字、解释或 Markdown 代码块，格式严格如下：
{
  "layout": "columns",
  "nodes": [
    { "id": "n1", "title": "根主题", "detail": "一句话概述", "parentId": "", "color": "1" },
    { "id": "n2", "title": "分支一", "detail": "该分支的核心要点", "parentId": "n1" },
    { "id": "n3", "title": "分支二", "detail": "该分支的核心要点", "parentId": "n1" }
  ],
  "edges": [
    { "from": "n1", "to": "n2", "label": "依赖", "toSide": "left" }
  ],
  "groups": [
    { "label": "分组名", "nodeIds": ["n2", "n3"] }
  ]
}

结构约束：
1. 第一个节点是根节点，parentId 为空字符串；其余节点的 parentId 必须指向已存在的节点 id，形成一棵树，禁止成环。
2. 节点总数在 ${AI_BUILD_MIN_NODES} 到 ${maxNodes} 个之间，优先保证层次清晰而不是堆砌数量。
3. 层级控制在 2 到 3 层；同一父节点下的分支数量不超过 ${AI_BUILD_MAX_SIBLINGS} 个。
4. title 不超过 24 个字，是名词性短语；detail 不超过 80 字，说明要点或下一步，不要重复标题。
5. id 使用 n1、n2、n3 这样连续的短标识。

可选字段（不用就整段省略，不要写空数组）：
- color：只给需要强调的节点上色，取 "1" 到 "6"；建议根节点用 "1"，关键分支用 "2" 或 "5"，普通节点不填。
- layout：整体形态，columns（分层多列，默认）或 radial（根居中、分支放射，适合关系图）。
- edges：只有"跨层级、非父子"的关系才额外加连线，必须同时给出 from 与 to；label 不超过 8 个字；toSide 可用 left/right/top/bottom 指定接入方向。
- groups：当节点超过 8 个、且能按主题自然分区时，用 groups 圈出 2 到 12 个同类节点，label 是分区名。`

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
  /** 结构不合规时回灌问题让模型自修的轮数，默认 1 轮，最多 2 轮。 */
  maxRepairRounds?: number
}

function parseAiBuildJson(content: string): unknown {
  const cleaned = content.trim().replace(/^```json\s*/i, "").replace(/```$/, "").trim()

  try {
    return JSON.parse(cleaned)
  }
  catch {
    // 模型偶尔会带上前后缀说明，退化到截取第一个 { 到最后一个 }。
    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}")
    if (start < 0 || end <= start) {
      return null
    }
    try {
      return JSON.parse(cleaned.slice(start, end + 1))
    }
    catch {
      return null
    }
  }
}

function buildAiBuildRepairPrompts(
  graph: AiBuildGraph,
  issues: AiBuildIssue[],
): { system: string, user: string } {
  const system = `你是一个 JSON 结构修复助手。用户会给你一份画布结构 JSON 和一份问题清单。
只做修复：保持节点含义、数量与层级基本不变，逐条解决问题，不要新增无关内容。
输出必须是修复后的完整 JSON（结构同输入），不要任何解释或 Markdown 代码块。`

  const payload = {
    nodes: graph.nodes.map(node => ({
      id: node.id,
      title: node.title,
      detail: node.detail,
      parentId: node.parentId,
      ...(node.color ? { color: node.color } : {}),
    })),
    edges: graph.edges,
    groups: graph.groups,
  }

  const user = `问题清单：
${issues.map((issue, index) => `${index + 1}. [${issue.level}] ${issue.message}`).join("\n")}

待修复的 JSON：
${JSON.stringify(payload)}

只输出修复后的 JSON。`

  return { system, user }
}

/** 调用原生 AI（或用户配置的直连供应商）生成一张画布的结构。 */
export async function requestAiBuild(options: AiBuildRequestOptions): Promise<AiBuildGraph> {
  const topic = options.topic.trim()
  if (!topic) {
    throw new Error("请输入想要构建的画布主题")
  }

  const maxNodes = Math.max(AI_BUILD_MIN_NODES, Math.min(options.maxNodes ?? AI_BUILD_MAX_NODES, AI_BUILD_MAX_NODES))
  const { system, user } = buildAiBuildPrompts({
    topic,
    maxNodes,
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

  let graph = normalizeAiBuildGraph(parseAiBuildJson(content), { maxNodes: options.maxNodes })
  if (!graph.nodes.length) {
    throw new Error("大模型没有返回可用的画布结构")
  }

  let issues = validateAiBuildGraph(graph, { maxNodes }).filter(issue => issue.fixable)
  const rounds = Math.max(0, Math.min(options.maxRepairRounds ?? 1, 2))

  for (let round = 0; round < rounds && issues.length; round += 1) {
    const repair = buildAiBuildRepairPrompts(graph, issues)
    const repaired = await requestCanvasAiCompletion(options.apiConfig, {
      system: repair.system,
      user: repair.user,
      temperature: 0.2,
      maxTokens: 2048,
      json: true,
      signal: options.signal,
    })

    const candidate = normalizeAiBuildGraph(parseAiBuildJson(repaired), { maxNodes: options.maxNodes })
    if (!candidate.nodes.length) {
      break
    }
    const candidateIssues = validateAiBuildGraph(candidate, { maxNodes }).filter(issue => issue.fixable)
    // 只在确实变好时替换，避免自修把结构改坏。
    if (candidateIssues.length >= issues.length) {
      break
    }
    graph = candidate
    issues = candidateIssues
  }

  if (issues.length) {
    graph.issues = issues
  }

  return graph
}
