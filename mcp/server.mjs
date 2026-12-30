#!/usr/bin/env node
/**
 * SiYuan Canvas MCP 服务器（stdio 传输，零依赖，Node >= 18）。
 *
 * 由思源内核以 stdio MCP server 方式拉起（设置 → AI → MCP），
 * 通过直接读写插件画布目录（默认 `<工作空间>/data/storage/petal/siyuan-canvas`）下的
 * `.canvas` 文件为智能体提供画布能力。
 * 只输出 JSON-RPC 到 stdout，日志一律写 stderr。
 */

import fs from "node:fs"
import path from "node:path"
import process from "node:process"
import { fileURLToPath } from "node:url"

export const SERVER_NAME = "siyuan-canvas"
export const SERVER_VERSION = "1.0.0"
export const PROTOCOL_VERSION = "2025-06-18"

export const CANVAS_FILE_VERSION = "1.0-1.0"
export const CARD_WIDTH = 264
export const CARD_HEIGHT = 176
export const COLUMN_GAP = 154
export const ROW_GAP = 44
export const GROUP_PADDING = 22
export const GROUP_HEADER_GAP = 22
export const NODE_MIN_WIDTH = 132
export const NODE_MAX_WIDTH = 330
// 文字特别多时先放宽卡片，避免高度触顶后出现滚动条
export const NODE_WIDE_MAX_WIDTH = 484
export const NODE_MIN_HEIGHT = 44
export const NODE_MAX_HEIGHT = 660
// 与 src/canvas/grid.ts 保持一致：行高 = 网格单位 22px，上下留白（内边距+边框）也占 1 个单位
export const LINE_HEIGHT = 22
export const HEIGHT_SLACK = 0
export const NODE_PADDING_X = 28
export const NODE_PADDING_Y = 22
export const SIDES = ["top", "right", "bottom", "left"]
export const COLOR_KEYS = ["1", "2", "3", "4", "5", "6"]

function log(...args) {
  process.stderr.write(`[canvas-mcp] ${args.map(String).join(" ")}\n`)
}

/* ------------------------------------------------------------------ *
 * 路径解析
 * ------------------------------------------------------------------ */

export function resolveCanvasRoot(env = process.env) {
  const explicit = (env.SIYUAN_CANVAS_ROOT || env.SIYUAN_CANVAS_DATA_DIR || "").trim()
  if (explicit) {
    return path.resolve(explicit)
  }
  const workspace = (env.SIYUAN_WORKSPACE_DIR || env.SIYUAN_WORKSPACE || "").trim()
  if (workspace) {
    return path.join(path.resolve(workspace), "data", "storage", "petal", "siyuan-canvas")
  }
  return ""
}

/**
 * 把工具入参里的路径解析成真实文件系统路径。
 * - `"/notes/a.canvas"`、`"notes/a.canvas"` 视为画布目录下的相对路径
 * - 已经是画布目录内的绝对路径则原样使用
 */
export function resolveCanvasPath(input, dataDir) {
  if (typeof input !== "string" || input.trim() === "") {
    throw new Error("path is required")
  }
  if (!dataDir) {
    throw new Error("canvas directory is unknown; set SIYUAN_CANVAS_ROOT")
  }
  const raw = input.trim()
  const root = path.resolve(dataDir)
  let full
  if (path.isAbsolute(raw)) {
    const withoutSlash = raw.replace(/^\/+/, "")
    const asRelative = path.resolve(root, withoutSlash)
    full = asRelative.startsWith(root + path.sep) || asRelative === root
      ? asRelative
      : path.resolve(raw)
  }
  else {
    full = path.resolve(root, raw)
  }
  const relative = path.relative(root, full)
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`path escapes the canvas directory: ${raw}`)
  }
  if (!full.toLowerCase().endsWith(".canvas")) {
    throw new Error(`not a .canvas file: ${raw}`)
  }
  return full
}

export function toCanvasRelative(fullPath, dataDir) {
  const relative = path.relative(path.resolve(dataDir), path.resolve(fullPath))
  return `/${relative.split(path.sep).join("/")}`
}

/* ------------------------------------------------------------------ *
 * Canvas 数据模型
 * ------------------------------------------------------------------ */

function asFiniteNumber(value, fallback) {
  const num = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""))
  return Number.isFinite(num) ? num : fallback
}

function textOf(node) {
  return typeof node?.text === "string" ? node.text : ""
}

// 14px 字号下的实测字宽（编辑器内量取）：CJK 14、大写 9.6、小写 7.5、数字 8.1、空格 4.7
const WIDE_CHAR_RE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u3000-\u303f]/
const UPPER_CHAR_RE = /[A-Z]/
const DIGIT_CHAR_RE = /[0-9]/
const SPACE_CHAR_RE = /[\s]/
// CJK 字宽稳定；含空格的西文断行只发生在词边界，需更多余量，否则会少算一行
const CJK_WIDTH_SAFETY = 1.04
const LATIN_WIDTH_SAFETY = 1.12

function charWidth(char) {
  if (WIDE_CHAR_RE.test(char)) {
    return 14
  }
  if (SPACE_CHAR_RE.test(char)) {
    return 4.7
  }
  if (UPPER_CHAR_RE.test(char)) {
    return 9.6
  }
  if (DIGIT_CHAR_RE.test(char)) {
    return 8.1
  }
  return 7.5
}

function measureLine(line) {
  const text = String(line ?? "")
  let width = 0
  let allWide = text.length > 0
  for (const char of text) {
    if (!WIDE_CHAR_RE.test(char)) {
      allWide = false
    }
    width += charWidth(char)
  }
  return width * (allWide ? CJK_WIDTH_SAFETY : LATIN_WIDTH_SAFETY)
}

/** 去掉 Markdown 强调标记后再量文本宽度 */
export function measureTextWidth(text) {
  const lines = String(text ?? "").replace(/\*\*|__|\*|_|`/g, "").split(/\r?\n/)
  return Math.max(0, ...lines.map(measureLine))
}

/** 按内容推导卡片宽度：短文本得到窄卡片，长文本最多 320 */
export function estimateNodeWidth(text) {
  const unit = LINE_HEIGHT
  const width = Math.ceil((measureTextWidth(text) + NODE_PADDING_X) / unit) * unit
  return Math.min(NODE_MAX_WIDTH, Math.max(NODE_MIN_WIDTH, width))
}

function wrappedLineCount(text, width) {
  const usable = Math.max(40, width - NODE_PADDING_X)
  return String(text ?? "").split(/\r?\n/).reduce((count, line) => {
    return count + Math.max(1, Math.ceil(measureLine(line) / usable))
  }, 0)
}

/** 按最终宽度折行后的行数计算高度；留 6px 余量，避免最后一行被 overflow 裁掉 */
export function estimateNodeHeight(text, width = CARD_WIDTH) {
  const lines = Math.max(1, wrappedLineCount(text, width))
  const height = NODE_PADDING_Y + lines * LINE_HEIGHT + HEIGHT_SLACK
  return Math.min(NODE_MAX_HEIGHT, Math.max(NODE_MIN_HEIGHT, Math.round(height)))
}

export function emptyCanvas() {
  return { version: CANVAS_FILE_VERSION, nodes: [], edges: [] }
}

export const GRID_UNIT = LINE_HEIGHT

/** 卡片坐标吸附到 22px 网格：方块边框正好压在背景圆点上。 */
export function snapGrid(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) {
    return 0
  }
  return Math.round(number / GRID_UNIT) * GRID_UNIT
}

/** 卡片尺寸向上取整到 22px 网格，保证右边框、下边框也落在圆点上。 */
export function snapGridSize(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) {
    return GRID_UNIT
  }
  return Math.max(GRID_UNIT, Math.ceil(number / GRID_UNIT) * GRID_UNIT)
}

/** 把整张画布的节点坐标与尺寸对齐到 22px 网格。 */
export function snapCanvasToGrid(canvas) {
  for (const node of canvas?.nodes || []) {
    if (!node || typeof node !== "object") {
      continue
    }
    node.x = snapGrid(node.x)
    node.y = snapGrid(node.y)
  }
  return canvas
}

export function normalizeColor(value) {
  const text = String(value ?? "").trim()
  return COLOR_KEYS.includes(text) ? text : ""
}

export function createNode(id, type, x, y, width, height, text, color = "") {
  const node = {
    id,
    type,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  }
  if (type === "text") {
    node.text = String(text ?? "")
  }
  else {
    node.label = String(text ?? "")
  }
  if (color) {
    node.color = color
  }
  return node
}

export function createEdge(id, fromNode, fromSide, toNode, toSide, label = "") {
  const edge = { id, fromNode, fromSide, toNode, toSide }
  if (label) {
    edge.label = String(label)
  }
  return edge
}

/* ------------------------------------------------------------------ *
 * 校验
 * ------------------------------------------------------------------ */

export function validateCanvas(canvas) {
  const errors = []
  const warnings = []
  if (!canvas || typeof canvas !== "object") {
    return { valid: false, errors: [{ message: "canvas must be an object" }], warnings }
  }
  if (typeof canvas.version !== "string" || canvas.version.trim() === "") {
    warnings.push({ message: `missing version; expected "${CANVAS_FILE_VERSION}"` })
  }
  const nodes = Array.isArray(canvas.nodes) ? canvas.nodes : null
  const edges = Array.isArray(canvas.edges) ? canvas.edges : null
  if (!nodes) {
    errors.push({ message: "nodes must be an array" })
  }
  if (!edges) {
    errors.push({ message: "edges must be an array" })
  }
  const seen = new Set()
  const nodeById = new Map()
  for (const [index, node] of (nodes || []).entries()) {
    const where = `nodes[${index}]`
    if (!node || typeof node !== "object") {
      errors.push({ message: `${where} must be an object` })
      continue
    }
    if (typeof node.id !== "string" || node.id.trim() === "") {
      errors.push({ message: `${where}.id must be a non-empty string` })
    }
    else if (seen.has(node.id)) {
      errors.push({ message: `${where}.id duplicated: ${node.id}` })
    }
    else {
      seen.add(node.id)
      nodeById.set(node.id, node)
    }
    if (node.type !== "text" && node.type !== "group" && node.type !== "file" && node.type !== "link") {
      errors.push({ message: `${where}.type is invalid: ${String(node.type)}` })
    }
    for (const key of ["x", "y", "width", "height"]) {
      if (!Number.isFinite(node[key])) {
        errors.push({ message: `${where}.${key} must be a number` })
      }
    }
    if (Number.isFinite(node.width) && node.width <= 0) {
      errors.push({ message: `${where}.width must be positive` })
    }
    if (Number.isFinite(node.height) && node.height <= 0) {
      errors.push({ message: `${where}.height must be positive` })
    }
    if (node.text !== undefined && typeof node.text !== "string") {
      errors.push({ message: `${where}.text must be a string` })
    }
    if (node.color !== undefined && node.color !== "" && !COLOR_KEYS.includes(String(node.color))) {
      errors.push({ message: `${where}.color is invalid: ${String(node.color)}` })
    }
  }
  const edgesSeen = new Set()
  for (const [index, edge] of (edges || []).entries()) {
    const where = `edges[${index}]`
    if (!edge || typeof edge !== "object") {
      errors.push({ message: `${where} must be an object` })
      continue
    }
    if (typeof edge.id !== "string" || edge.id.trim() === "") {
      errors.push({ message: `${where}.id must be a non-empty string` })
    }
    else if (edgesSeen.has(edge.id)) {
      errors.push({ message: `${where}.id duplicated: ${edge.id}` })
    }
    else {
      edgesSeen.add(edge.id)
    }
    if (!nodeById.has(edge.fromNode)) {
      errors.push({ message: `${where}.fromNode does not reference a node: ${String(edge.fromNode)}` })
    }
    if (!nodeById.has(edge.toNode)) {
      errors.push({ message: `${where}.toNode does not reference a node: ${String(edge.toNode)}` })
    }
    for (const key of ["fromSide", "toSide"]) {
      if (edge[key] !== undefined && !SIDES.includes(edge[key])) {
        errors.push({ message: `${where}.${key} is invalid: ${String(edge[key])}` })
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings }
}

export function summarizeCanvas(canvas) {
  const nodes = Array.isArray(canvas?.nodes) ? canvas.nodes : []
  const edges = Array.isArray(canvas?.edges) ? canvas.edges : []
  const groups = nodes.filter(node => node?.type === "group")
  const cards = nodes.filter(node => node?.type === "text")
  return {
    nodes: nodes.length,
    edges: edges.length,
    groups: groups.length,
    cards: cards.length,
    titles: cards
      .map(node => textOf(node).split(/\r?\n/)[0]?.replace(/[*#>\s]+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 40),
  }
}

/* ------------------------------------------------------------------ *
 * 大纲 → 画布
 * ------------------------------------------------------------------ */

function sectionTitleText(title) {
  const text = String(title ?? "").trim()
  return text ? `**${text}**` : "**未命名主题**"
}

function bulletText(value) {
  return String(value ?? "").trim()
}

/**
 * 把结构化大纲转换成画布：
 * 每个 section 生成标题卡片 + 要点卡片，卡片尺寸默认按内容自适应；
 * 传入 cardWidth/cardHeight/uniform 时统一为固定尺寸。要点不少于 3 条才生成分组框。
 */
export function buildCanvasFromOutline(outline = {}) {
  const sections = Array.isArray(outline.sections) ? outline.sections : []
  const flatCards = Array.isArray(outline.cards) ? outline.cards : []
  const direction = outline.direction === "rows" ? "rows" : "columns"
  const originX = asFiniteNumber(outline.originX, 40)
  const originY = asFiniteNumber(outline.originY, 40)
  const rowGap = Math.max(8, asFiniteNumber(outline.rowGap, ROW_GAP))
  const requestedWidth = asFiniteNumber(outline.cardWidth ?? outline.nodeWidth, 0)
  const requestedHeight = asFiniteNumber(outline.cardHeight, 0)
  const uniformMode = outline.uniform === true || requestedWidth > 0 || requestedHeight > 0
  const requestedGap = asFiniteNumber(outline.columnGap, 0)

  const nodes = []
  const edges = []
  let nodeSeq = 0
  let edgeSeq = 0
  let sectionSeq = 0

  const pushNode = (type, x, y, width, height, text, color) => {
    nodeSeq += 1
    const node = createNode(`n${nodeSeq}`, type, x, y, width, height, text, color)
    nodes.push(node)
    return node
  }
  const pushEdge = (fromNode, fromSide, toNode, toSide, label) => {
    edgeSeq += 1
    edges.push(createEdge(`e${edgeSeq}`, fromNode, fromSide, toNode, toSide, label))
    return edges[edges.length - 1]
  }

  const columns = sections.length > 0
    ? sections.map((section, index) => ({
        section,
        title: section?.title,
        bullets: Array.isArray(section?.bullets) ? section.bullets.map(bulletText).filter(Boolean) : [],
        color: normalizeColor(section?.color) || COLOR_KEYS[index % COLOR_KEYS.length],
      }))
    : [{ section: {}, title: outline.title || "画布", bullets: flatCards.map(bulletText).filter(Boolean), color: COLOR_KEYS[0] }]

  const uniformWidth = Math.min(NODE_MAX_WIDTH, Math.max(NODE_MIN_WIDTH, Math.round(requestedWidth || CARD_WIDTH)))
  const uniformHeight = uniformMode
    ? Math.min(NODE_MAX_HEIGHT, Math.max(NODE_MIN_HEIGHT, Math.round(
        requestedHeight > 0
          ? requestedHeight
          : Math.max(...columns.flatMap(column => [sectionTitleText(column.title), ...column.bullets])
              .map(text => estimateNodeHeight(text, uniformWidth))),
      )))
    : 0
  const sizeOf = (text) => {
    if (uniformMode) {
      return { width: uniformWidth, height: uniformHeight }
    }
    let width = estimateNodeWidth(text)
    let height = estimateNodeHeight(text, width)
    if (height >= NODE_MAX_HEIGHT) {
      width = NODE_WIDE_MAX_WIDTH
      height = estimateNodeHeight(text, width)
    }
    return { width, height }
  }

  const sectionHeaders = new Map()
  let cursorX = originX
  for (const [index, column] of columns.entries()) {
    sectionSeq += 1
    const color = column.color
    const headerText = sectionTitleText(column.title ?? outline.sections?.[index]?.title)
    const headerSize = sizeOf(headerText)
    const header = pushNode("text", cursorX, originY, headerSize.width, headerSize.height, headerText, color)
    sectionHeaders.set(index, header)
    let cursorY = originY + headerSize.height + rowGap
    let columnWidth = headerSize.width
    const bulletNodes = []
    for (const bullet of column.bullets) {
      const size = sizeOf(bullet)
      const card = pushNode("text", cursorX, cursorY, size.width, size.height, bullet, "")
      bulletNodes.push(card)
      pushEdge(header.id, "bottom", card.id, "top", "")
      cursorY += size.height + rowGap
      columnWidth = Math.max(columnWidth, size.width)
    }
    const contentHeight = cursorY - rowGap - originY
    // 要点太少的列不画分组框，避免大框里只有一两张小卡
    const withGroup = column.bullets.length >= 3
    if (withGroup) {
      const group = pushNode(
        "group",
        cursorX - GROUP_PADDING,
        originY - GROUP_PADDING,
        columnWidth + GROUP_PADDING * 2,
        contentHeight + GROUP_PADDING * 2,
        String(column.title ?? `分组 ${sectionSeq}`),
        color,
      )
      // 分组框放在成员之前，编辑器渲染时分组在底层
      nodes.pop()
      nodes.unshift(group)
    }

    const unitWidth = withGroup ? columnWidth + GROUP_PADDING * 2 : columnWidth
    const unitHeight = withGroup ? contentHeight + GROUP_PADDING * 2 : contentHeight
    const gap = requestedGap > 0 ? Math.max(40, requestedGap) : Math.max(64, Math.round(columnWidth / 2))
    const advance = direction === "rows" ? unitHeight + gap : unitWidth + gap
    cursorX += advance
  }

  if (Array.isArray(outline.links)) {
    for (const link of outline.links) {
      const fromIndex = findSectionIndex(columns, link?.from)
      const toIndex = findSectionIndex(columns, link?.to)
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
        continue
      }
      const from = sectionHeaders.get(fromIndex)
      const to = sectionHeaders.get(toIndex)
      if (from && to) {
        pushEdge(from.id, direction === "rows" ? "bottom" : "right", to.id, direction === "rows" ? "top" : "left", bulletText(link?.label))
      }
    }
  }

  return snapCanvasToGrid({ version: CANVAS_FILE_VERSION, nodes, edges })
}

function findSectionIndex(columns, key) {
  const target = bulletText(key).toLowerCase()
  if (!target) {
    return -1
  }
  return columns.findIndex(column => String(column.title ?? "").trim().toLowerCase() === target)
}

/* ------------------------------------------------------------------ *
 * 重新布局
 * ------------------------------------------------------------------ */

export function layoutCanvas(canvas, options = {}) {
  const nodes = Array.isArray(canvas?.nodes) ? canvas.nodes.map(node => ({ ...node })) : []
  const edges = Array.isArray(canvas?.edges) ? canvas.edges.map(edge => ({ ...edge })) : []
  if (nodes.length === 0) {
    return snapCanvasToGrid({ version: canvas?.version || CANVAS_FILE_VERSION, nodes: [], edges })
  }
  const originX = asFiniteNumber(options.originX, 40)
  const originY = asFiniteNumber(options.originY, 40)
  const columnGap = Math.max(40, asFiniteNumber(options.columnGap, COLUMN_GAP))
  const rowGap = Math.max(8, asFiniteNumber(options.rowGap, ROW_GAP))
  const maxColumnHeight = Math.max(400, asFiniteNumber(options.maxColumnHeight, 1600))
  const direction = options.direction === "rows" ? "rows" : "columns"
  const pad = GROUP_PADDING

  const groupNodes = nodes.filter(node => node.type === "group")
  const groupIds = new Set(groupNodes.map(node => node.id))
  const membersOf = (group) => {
    const left = group.x
    const top = group.y
    const right = group.x + group.width
    const bottom = group.y + group.height
    return nodes.filter((node) => {
      if (node.type === "group" || groupIds.has(node.id)) {
        return false
      }
      const cx = node.x + node.width / 2
      const cy = node.y + node.height / 2
      return cx >= left && cx <= right && cy >= top && cy <= bottom
    })
  }
  const grouped = new Set()
  const units = []
  for (const group of groupNodes) {
    const members = membersOf(group)
    members.forEach(member => grouped.add(member.id))
    units.push({ kind: "group", group, members })
  }
  for (const node of nodes) {
    if (node.type === "group" || grouped.has(node.id)) {
      continue
    }
    units.push({ kind: "node", node, members: [node] })
  }
  units.sort((left, right) => {
    const ly = left.kind === "group" ? left.group.y : left.node.y
    const ry = right.kind === "group" ? right.group.y : right.node.y
    if (Math.abs(ly - ry) > 1) {
      return ly - ry
    }
    const lx = left.kind === "group" ? left.group.x : left.node.x
    const rx = right.kind === "group" ? right.group.x : right.node.x
    return lx - rx
  })

  let cursorX = originX
  let cursorY = originY
  let columnWidth = 0
  for (const unit of units) {
    if (unit.kind === "node") {
      const node = unit.node
      if (cursorY > originY && cursorY + node.height - originY > maxColumnHeight) {
        cursorX += columnWidth + columnGap
        cursorY = originY
        columnWidth = 0
      }
      node.x = cursorX
      node.y = cursorY
      cursorY += node.height + rowGap
      columnWidth = Math.max(columnWidth, node.width)
      continue
    }
    const group = unit.group
    const minX = Math.min(...unit.members.map(node => node.x))
    const minY = Math.min(...unit.members.map(node => node.y))
    const maxX = Math.max(...unit.members.map(node => node.x + node.width))
    const maxY = Math.max(...unit.members.map(node => node.y + node.height))
    const width = maxX - minX + pad * 2
    const height = maxY - minY + pad * 2
    if (cursorY > originY && cursorY + height - originY > maxColumnHeight) {
      cursorX += columnWidth + columnGap
      cursorY = originY
      columnWidth = 0
    }
    const offsetX = cursorX + pad - minX
    const offsetY = cursorY + pad - minY
    for (const member of unit.members) {
      member.x += offsetX
      member.y += offsetY
    }
    group.x = cursorX
    group.y = cursorY
    group.width = width
    group.height = height
    const advance = direction === "rows" ? height + columnGap : width + columnGap
    if (direction === "rows") {
      cursorY += height + columnGap
      columnWidth = Math.max(columnWidth, width)
    }
    else {
      cursorX += advance
      cursorY = originY
      columnWidth = width
    }
  }
  return snapCanvasToGrid({ version: canvas?.version || CANVAS_FILE_VERSION, nodes, edges })
}

/* ------------------------------------------------------------------ *
 * 文件读写
 * ------------------------------------------------------------------ */

export function readCanvasFile(fullPath) {
  const raw = fs.readFileSync(fullPath, "utf8")
  return JSON.parse(raw)
}

export function writeCanvasFile(fullPath, canvas) {
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  const text = `${JSON.stringify(canvas, null, 2)}\n`
  fs.writeFileSync(fullPath, text, "utf8")
  return text.length
}

export function listCanvasFiles(dataDir, options = {}) {
  if (!dataDir) {
    throw new Error("canvas directory is unknown; set SIYUAN_CANVAS_ROOT")
  }
  const root = path.resolve(dataDir)
  const startRelative = String(options.dir ?? "/").trim() || "/"
  const start = path.resolve(root, startRelative.replace(/^\/+/, ""))
  if (start !== root && !start.startsWith(root + path.sep)) {
    throw new Error(`dir escapes the canvas directory: ${startRelative}`)
  }
  const query = String(options.query ?? "").trim().toLowerCase()
  const limit = Math.max(1, Math.min(1000, asFiniteNumber(options.limit, 200)))
  const results = []
  const walk = (dir, depth) => {
    if (results.length >= limit || depth > 12) {
      return
    }
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    }
    catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) {
        continue
      }
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
        continue
      }
      if (!entry.name.toLowerCase().endsWith(".canvas")) {
        continue
      }
      const relative = toCanvasRelative(full, root)
      if (query && !relative.toLowerCase().includes(query)) {
        continue
      }
      let size = 0
      let updatedAt = 0
      try {
        const stat = fs.statSync(full)
        size = stat.size
        updatedAt = stat.mtimeMs
      }
      catch {}
      results.push({ path: relative, name: entry.name, size, updatedAt })
      if (results.length >= limit) {
        return
      }
    }
  }
  walk(start, 0)
  results.sort((left, right) => right.updatedAt - left.updatedAt)
  return results
}

/* ------------------------------------------------------------------ *
 * 工具定义
 * ------------------------------------------------------------------ */

const canvasSchema = {
  type: "object",
  description: "JSON Canvas 对象：{ version, nodes: [...], edges: [...] }",
  properties: {
    version: { type: "string" },
    nodes: { type: "array", items: { type: "object" } },
    edges: { type: "array", items: { type: "object" } },
  },
  required: ["nodes", "edges"],
}

export const TOOLS = [
  {
    name: "canvas_list",
    description: "列出画布目录下的 .canvas 画布文件，可按目录和关键字过滤。",
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string", description: "起始目录，默认 / 表示画布根目录" },
        query: { type: "string", description: "路径关键字（不区分大小写）" },
        limit: { type: "number", description: "最多返回条数，默认 200" },
      },
    },
  },
  {
    name: "canvas_read",
    description: "读取一个 .canvas 文件的完整 JSON 内容，并返回节点/连线统计。",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string", description: "画布路径，如 /notes/plan.canvas" } },
      required: ["path"],
    },
  },
  {
    name: "canvas_validate",
    description: "校验画布结构（节点 id 唯一、坐标数值合法、连线引用的节点存在），返回错误与警告。",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "要校验的画布路径" },
        canvas: canvasSchema,
      },
    },
  },
  {
    name: "canvas_write",
    description: "把完整的 JSON Canvas 对象写入 .canvas 文件（父目录自动创建）。写入后请用 canvas_validate 校验。",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        canvas: canvasSchema,
        validate: { type: "boolean", description: "写入前校验，默认 true" },
      },
      required: ["path", "canvas"],
    },
  },
  {
    name: "canvas_build",
    description: "根据主题大纲一次性生成画布：每个 section 生成标题卡片与要点卡片（短文本用窄卡片，尺寸按内容自适应；要点不少于 3 条时再包一层分组框），按列排布后写入文件。适合把文章/笔记整理成结构图。",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "目标画布路径" },
        title: { type: "string", description: "画布标题（无 sections 时作为唯一分组标题）" },
        direction: { type: "string", enum: ["columns", "rows"], description: "分组排布方向，默认 columns" },
        cardWidth: { type: "number", description: "统一卡片宽度（140-320）。传入后所有卡片同宽同高；不传则按内容自适应" },
        cardHeight: { type: "number", description: "统一卡片高度（52-360），配合 uniform/cardWidth 使用" },
        uniform: { type: "boolean", description: "true 时所有卡片统一尺寸（默认宽 260、高取内容最大值）" },
        nodeWidth: { type: "number", description: "旧参数，等同 cardWidth" },
        sections: {
          type: "array",
          description: "主题分组",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              bullets: { type: "array", items: { type: "string" } },
              color: { type: "string", description: "1-6 之一" },
            },
            required: ["title"],
          },
        },
        links: {
          type: "array",
          description: "分组之间的连线，from/to 用分组标题匹配",
          items: {
            type: "object",
            properties: {
              from: { type: "string" },
              to: { type: "string" },
              label: { type: "string" },
            },
            required: ["from", "to"],
          },
        },
        overwrite: { type: "boolean", description: "目标已存在时是否覆盖，默认 false" },
      },
      required: ["path"],
    },
  },
  {
    name: "canvas_layout",
    description: "重新排列已有画布的节点：按阅读顺序分列排布，分组框会带着内部节点整体移动。",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        direction: { type: "string", enum: ["columns", "rows"] },
        columnGap: { type: "number" },
        rowGap: { type: "number" },
        maxColumnHeight: { type: "number", description: "单列最大高度，默认 1600" },
      },
      required: ["path"],
    },
  },
]

/* ------------------------------------------------------------------ *
 * 工具实现
 * ------------------------------------------------------------------ */

function ok(value) {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] }
}

function fail(message) {
  return { content: [{ type: "text", text: `错误：${message}` }], isError: true }
}

export function callTool(name, args = {}, context = {}) {
  const dataDir = context.dataDir ?? resolveCanvasRoot()
  try {
    switch (name) {
      case "canvas_list":
        return ok({ dataDir, files: listCanvasFiles(dataDir, args) })
      case "canvas_read": {
        const full = resolveCanvasPath(args.path, dataDir)
        const canvas = readCanvasFile(full)
        return ok({ path: toCanvasRelative(full, dataDir), summary: summarizeCanvas(canvas), canvas })
      }
      case "canvas_validate": {
        let canvas = args.canvas
        let target = ""
        if (!canvas) {
          const full = resolveCanvasPath(args.path, dataDir)
          canvas = readCanvasFile(full)
          target = toCanvasRelative(full, dataDir)
        }
        const result = validateCanvas(canvas)
        return ok({ ...result, path: target, summary: summarizeCanvas(canvas) })
      }
      case "canvas_write": {
        const full = resolveCanvasPath(args.path, dataDir)
        const canvas = args.canvas
        if (args.validate !== false) {
          const result = validateCanvas(canvas)
          if (!result.valid) {
            return fail(`画布结构不合法：${result.errors.map(item => item.message).join("; ")}`)
          }
        }
        const bytes = writeCanvasFile(full, canvas)
        return ok({ path: toCanvasRelative(full, dataDir), bytes, summary: summarizeCanvas(canvas) })
      }
      case "canvas_build": {
        const full = resolveCanvasPath(args.path, dataDir)
        if (fs.existsSync(full) && args.overwrite !== true) {
          return fail(`目标已存在：${toCanvasRelative(full, dataDir)}，需要覆盖请传 overwrite: true`)
        }
        const canvas = buildCanvasFromOutline(args)
        const result = validateCanvas(canvas)
        if (!result.valid) {
          return fail(`生成的画布不合法：${result.errors.map(item => item.message).join("; ")}`)
        }
        writeCanvasFile(full, canvas)
        return ok({ path: toCanvasRelative(full, dataDir), summary: summarizeCanvas(canvas), canvas })
      }
      case "canvas_layout": {
        const full = resolveCanvasPath(args.path, dataDir)
        const canvas = readCanvasFile(full)
        const next = layoutCanvas(canvas, args)
        const result = validateCanvas(next)
        if (!result.valid) {
          return fail(`布局后的画布不合法：${result.errors.map(item => item.message).join("; ")}`)
        }
        writeCanvasFile(full, next)
        return ok({ path: toCanvasRelative(full, dataDir), summary: summarizeCanvas(next) })
      }
      default:
        return fail(`未知工具：${name}`)
    }
  }
  catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}

/* ------------------------------------------------------------------ *
 * JSON-RPC / MCP 传输
 * ------------------------------------------------------------------ */

function respond(id, result) {
  writeMessage({ jsonrpc: "2.0", id, result })
}

function respondError(id, code, message) {
  writeMessage({ jsonrpc: "2.0", id, error: { code, message } })
}

function writeMessage(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

export function handleMessage(message) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    return
  }
  const { id, method, params } = message
  const isNotification = id === undefined || id === null
  switch (method) {
    case "initialize":
      respond(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      })
      return
    case "ping":
      if (!isNotification) {
        respond(id, {})
      }
      return
    case "tools/list":
      respond(id, { tools: TOOLS })
      return
    case "tools/call": {
      const name = params?.name
      const args = params?.arguments ?? {}
      if (typeof name !== "string" || name === "") {
        respondError(id, -32602, "tools/call requires a tool name")
        return
      }
      respond(id, callTool(name, args))
      return
    }
    case "notifications/initialized":
    case "notifications/cancelled":
    case "initialized":
      return
    default:
      if (!isNotification) {
        respondError(id, -32601, `method not found: ${String(method)}`)
      }
  }
}

export function startServer(input = process.stdin, dataDir = resolveCanvasRoot()) {
  let buffer = ""
  input.setEncoding("utf8")
  input.on("data", (chunk) => {
    buffer += chunk
    let index = buffer.indexOf("\n")
    while (index >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (line) {
        try {
          const message = JSON.parse(line)
          handleMessage(message)
        }
        catch (error) {
          log("invalid json:", error instanceof Error ? error.message : String(error))
        }
      }
      index = buffer.indexOf("\n")
    }
  })
  input.on("end", () => process.exit(0))
  log(`stdio server ready, dataDir=${dataDir || "(unset)"}, node=${process.version}`)
  return dataDir
}

// 注意：不能用 new URL(import.meta.url).pathname，工作空间路径含中文时它保留 %XX 转义，
// 与 process.argv[1] 的解码路径对不上，服务会静默退出。
const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (invokedDirectly) {
  startServer()
}

export default { TOOLS, callTool, handleMessage, startServer }
