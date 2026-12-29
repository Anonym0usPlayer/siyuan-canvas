import type { CanvasDocument, CanvasEdge, CanvasNode, CanvasSide } from "@/canvas/types"
import { buildColorStyles, getColorThemeById } from "@/canvas/canvas-color-themes"

const PADDING = 32
const FONT_FAMILY = "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const DEFAULT_EDGE_COLOR = "#64748b"
const COLOR_STYLES = buildColorStyles(getColorThemeById("classic"))

interface TextLine {
  text: string
  heading: boolean
}

interface RenderLine {
  text: string
  fontSize: number
  lineHeight: number
  bold: boolean
  heading: boolean
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return "0"
  return Number(value.toFixed(2)).toString()
}

function resolveColor(value?: string): string | null {
  const color = value?.trim()
  if (!color) return null

  const preset = COLOR_STYLES[color]
  if (preset) return preset.border

  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) {
    return color
  }

  return null
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,!?:;]|$)/g, "$1$2")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
}

function normalizeTextLines(raw: string): TextLine[] {
  const result: TextLine[] = []

  for (const rawLine of raw.replace(/\r\n?/g, "\n").split("\n")) {
    let line = rawLine.trimEnd()
    let heading = false

    const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.*)$/)
    if (headingMatch) {
      heading = true
      line = headingMatch[1]
    } else {
      line = line.replace(/^\s{0,3}(?:>\s?|[-*+]\s+|\d+[.)]\s+)/, "")
    }

    result.push({
      text: stripInlineMarkdown(line).trim(),
      heading,
    })
  }

  while (result.length > 0 && !result[0].text) result.shift()
  while (result.length > 0 && !result[result.length - 1].text) result.pop()

  return result
}

function normalizePlainLines(raw: string): TextLine[] {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(line => ({ text: line.trim(), heading: false }))
    .filter(line => line.text.length > 0)
}

function estimateCharWidth(char: string, fontSize: number): number {
  const codePoint = char.codePointAt(0) ?? 0
  if (char === " ") return fontSize * 0.32
  if (char === "\t") return fontSize * 1.2
  if (codePoint >= 0x2E80) return fontSize
  if (/[A-Z]/.test(char)) return fontSize * 0.66
  if (/[0-9]/.test(char)) return fontSize * 0.58
  if (/[.,:;!?'"|()[\]{}]/.test(char)) return fontSize * 0.34
  return fontSize * 0.56
}

function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let width = 0
  for (const char of text) {
    width += estimateCharWidth(char, fontSize)
  }
  return width * (bold ? 1.04 : 1)
}

function wrapText(text: string, maxWidth: number, fontSize: number, bold: boolean): string[] {
  const lines: string[] = []
  let current = ""
  let currentWidth = 0

  for (const char of text) {
    const charWidth = estimateCharWidth(char, fontSize) * (bold ? 1.04 : 1)
    if (current && currentWidth + charWidth > maxWidth) {
      lines.push(current)
      if (char === " ") {
        current = ""
        currentWidth = 0
      } else {
        current = char
        currentWidth = charWidth
      }
    } else {
      current += char
      currentWidth += charWidth
    }
  }

  if (current || lines.length === 0) {
    lines.push(current)
  }

  return lines
}

function truncateWithEllipsis(
  text: string,
  maxWidth: number,
  fontSize: number,
  bold = false,
  force = false,
): string {
  if (!force && estimateTextWidth(text, fontSize, bold) <= maxWidth) return text

  let result = text
  while (result.length > 0 && estimateTextWidth(`${result}…`, fontSize, bold) > maxWidth) {
    result = result.slice(0, -1)
  }
  return `${result}…`
}

function getNodeRawText(node: CanvasNode): string {
  switch (node.type) {
    case "text":
      return node.text || ""
    case "file":
      {
        const file = node.file || ""
        const baseName = file.split("/").pop() || file
        return node.subpath ? `${baseName} › ${node.subpath}` : baseName
      }
    case "link":
      return node.url || ""
    case "query":
      return node.sql || ""
    case "group":
      return node.label || ""
  }
}

function renderNodeText(node: CanvasNode, x: number, y: number): string {
  const width = node.width
  const height = node.height
  if (width < 24 || height < 16) return ""

  const rawText = getNodeRawText(node)
  if (!rawText.trim()) return ""

  const padX = Math.min(14, Math.max(8, width * 0.07))
  const padY = Math.min(14, Math.max(6, height * 0.1))
  const maxWidth = Math.max(8, width - padX * 2)
  const availableHeight = Math.max(1, height - padY * 2)

  let baseFontSize = height < 30 ? 10 : height < 54 ? 12 : height < 80 ? 13 : 14
  if (node.type === "file" || node.type === "link") baseFontSize = Math.min(baseFontSize, 13)
  if (node.type === "query") baseFontSize = Math.min(baseFontSize, 12)
  const headingFontSize = Math.min(18, baseFontSize + 2)

  const normalized = node.type === "text"
    ? normalizeTextLines(rawText)
    : normalizePlainLines(rawText)
  if (normalized.length === 0) return ""

  const lines: RenderLine[] = []
  for (const sourceLine of normalized) {
    const fontSize = sourceLine.heading ? headingFontSize : baseFontSize
    const lineHeight = Math.round(fontSize * (sourceLine.heading ? 1.4 : 1.5))

    if (!sourceLine.text) {
      lines.push({
        text: "",
        fontSize: baseFontSize,
        lineHeight: Math.round(baseFontSize * 1.15),
        bold: false,
        heading: false,
      })
      continue
    }

    const wrapped = wrapText(sourceLine.text, maxWidth, fontSize, sourceLine.heading)
    for (const wrappedLine of wrapped) {
      lines.push({
        text: wrappedLine,
        fontSize,
        lineHeight,
        bold: sourceLine.heading,
        heading: sourceLine.heading,
      })
    }
  }

  const visible: RenderLine[] = []
  let usedHeight = 0
  for (const line of lines) {
    if (usedHeight + line.lineHeight > availableHeight + 0.5) break
    visible.push(line)
    usedHeight += line.lineHeight
  }

  if (visible.length === 0 && availableHeight >= 8) {
    visible.push(lines[0])
    usedHeight = lines[0].lineHeight
  }
  if (visible.length === 0) return ""

  if (visible.length < lines.length) {
    const last = visible[visible.length - 1]
    visible[visible.length - 1] = {
      ...last,
      text: truncateWithEllipsis(last.text, maxWidth, last.fontSize, last.bold, true),
    }
  }

  const totalHeight = visible.reduce((sum, line) => sum + line.lineHeight, 0)
  const startTop = totalHeight <= availableHeight
    ? y + (height - totalHeight) / 2
    : y + padY

  let top = startTop
  const tspans = visible.map((line) => {
    const baseline = top + line.lineHeight / 2 + line.fontSize * 0.34
    top += line.lineHeight
    return `<tspan x="${fmt(x + padX)}" y="${fmt(baseline)}" font-size="${fmt(line.fontSize)}"${line.bold ? ' font-weight="700"' : ""} fill="${line.heading ? "#0f172a" : "#334155"}">${escapeXml(line.text || " ")}</tspan>`
  }).join("")

  return `<text font-family="${FONT_FAMILY}">${tspans}</text>`
}

function computeBounds(nodes: CanvasNode[]) {
  if (nodes.length === 0) {
    return { left: 0, top: 0, width: 1, height: 1 }
  }

  const minX = Math.min(...nodes.map(node => node.x))
  const minY = Math.min(...nodes.map(node => node.y))
  const maxX = Math.max(...nodes.map(node => node.x + node.width))
  const maxY = Math.max(...nodes.map(node => node.y + node.height))

  return {
    left: minX - PADDING,
    top: minY - PADDING,
    width: Math.max(1, maxX - minX + PADDING * 2),
    height: Math.max(1, maxY - minY + PADDING * 2),
  }
}

function getNodeVisual(node: CanvasNode): { fill: string, fillOpacity?: string, stroke: string, strokeDasharray?: string } {
  const color = resolveColor(node.color)

  if (node.type === "group") {
    return color
      ? { fill: color, fillOpacity: "0.08", stroke: color, strokeDasharray: "6 5" }
      : { fill: "#f1f5f9", fillOpacity: "0.55", stroke: "#94a3b8", strokeDasharray: "6 5" }
  }

  if (color) {
    return { fill: color, fillOpacity: "0.09", stroke: color }
  }

  switch (node.type) {
    case "file":
      return { fill: "#ffffff", stroke: "#a9c4f5" }
    case "link":
      return { fill: "#fffaf3", stroke: "#e7bd8a" }
    case "query":
      return { fill: "#faf7ff", stroke: "#c4b5fd" }
    case "text":
    default:
      return { fill: "#ffffff", stroke: "#d5dde8" }
  }
}

function renderGroupLabel(node: CanvasNode, x: number, y: number): string {
  const label = stripInlineMarkdown(typeof node.label === "string" ? node.label : "").trim()
  if (!label || node.width < 24) return ""

  const fontSize = 13
  const text = truncateWithEllipsis(label, Math.max(8, node.width - 24), fontSize, true)
  return `<text x="${fmt(x + 12)}" y="${fmt(y + 22)}" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="600" fill="#64748b">${escapeXml(text)}</text>`
}

function renderNode(node: CanvasNode, bounds: { left: number, top: number }): string {
  const x = node.x - bounds.left
  const y = node.y - bounds.top
  const width = Math.max(1, node.width)
  const height = Math.max(1, node.height)
  const visual = getNodeVisual(node)
  const rx = node.type === "group" ? 10 : Math.min(8, width / 4, height / 4)
  const fillOpacity = visual.fillOpacity ? ` fill-opacity="${visual.fillOpacity}"` : ""
  const dash = visual.strokeDasharray ? ` stroke-dasharray="${visual.strokeDasharray}"` : ""

  const rect = `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" rx="${fmt(rx)}" fill="${visual.fill}"${fillOpacity} stroke="${visual.stroke}" stroke-width="${node.type === "group" ? "1.2" : "1.3"}"${dash}/>`

  if (node.type === "group") {
    return rect
  }

  return `${rect}${renderNodeText(node, x, y)}`
}

function oppositeSide(side: CanvasSide): CanvasSide {
  switch (side) {
    case "left":
      return "right"
    case "right":
      return "left"
    case "top":
      return "bottom"
    case "bottom":
      return "top"
  }
}

function isCanvasSide(value: unknown): value is CanvasSide {
  return value === "left" || value === "right" || value === "top" || value === "bottom"
}

function resolveEdgeSides(from: CanvasNode, to: CanvasNode, fromSide?: CanvasSide, toSide?: CanvasSide): [CanvasSide, CanvasSide] {
  if (isCanvasSide(fromSide) && isCanvasSide(toSide)) return [fromSide, toSide]
  if (isCanvasSide(fromSide)) return [fromSide, oppositeSide(fromSide)]
  if (isCanvasSide(toSide)) return [oppositeSide(toSide), toSide]

  const dx = (to.x + to.width / 2) - (from.x + from.width / 2)
  const dy = (to.y + to.height / 2) - (from.y + from.height / 2)
  const defaultFrom: CanvasSide = Math.abs(dx) >= Math.abs(dy)
    ? (dx >= 0 ? "right" : "left")
    : (dy >= 0 ? "bottom" : "top")

  return [defaultFrom, oppositeSide(defaultFrom)]
}

function getSidePoint(node: CanvasNode, side: CanvasSide): { x: number, y: number } {
  switch (side) {
    case "left":
      return { x: node.x, y: node.y + node.height / 2 }
    case "right":
      return { x: node.x + node.width, y: node.y + node.height / 2 }
    case "top":
      return { x: node.x + node.width / 2, y: node.y }
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + node.height }
  }
}

function sideVector(side: CanvasSide): { x: number, y: number } {
  switch (side) {
    case "left":
      return { x: -1, y: 0 }
    case "right":
      return { x: 1, y: 0 }
    case "top":
      return { x: 0, y: -1 }
    case "bottom":
      return { x: 0, y: 1 }
  }
}

function renderArrowhead(tip: { x: number, y: number }, previous: { x: number, y: number }, color: string): string {
  const dx = tip.x - previous.x
  const dy = tip.y - previous.y
  const length = Math.hypot(dx, dy)
  if (length < 0.001) return ""

  const ux = dx / length
  const uy = dy / length
  const size = 9
  const halfWidth = 4.5
  const baseX = tip.x - ux * size
  const baseY = tip.y - uy * size
  const px = -uy * halfWidth
  const py = ux * halfWidth

  return `<polygon points="${fmt(tip.x)},${fmt(tip.y)} ${fmt(baseX + px)},${fmt(baseY + py)} ${fmt(baseX - px)},${fmt(baseY - py)}" fill="${color}"/>`
}

function renderEdgeLabel(label: string, midpoint: { x: number, y: number }): string {
  const text = stripInlineMarkdown(label).trim()
  if (!text) return ""

  const fontSize = 11.5
  const maxWidth = 220
  const displayText = truncateWithEllipsis(text, maxWidth - 14, fontSize)
  const width = Math.min(maxWidth, estimateTextWidth(displayText, fontSize) + 14)
  const height = 19

  return `<g><rect x="${fmt(midpoint.x - width / 2)}" y="${fmt(midpoint.y - height / 2)}" width="${fmt(width)}" height="${height}" rx="5" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.8"/><text x="${fmt(midpoint.x)}" y="${fmt(midpoint.y + 4)}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${fontSize}" fill="#475569">${escapeXml(displayText)}</text></g>`
}

function renderEdge(edge: CanvasEdge, nodeMap: Map<string, CanvasNode>, bounds: { left: number, top: number }): string {
  const from = nodeMap.get(edge.fromNode)
  const to = nodeMap.get(edge.toNode)
  if (!from || !to) return ""

  const [fromSide, toSide] = resolveEdgeSides(from, to, edge.fromSide, edge.toSide)
  const fromPoint = getSidePoint(from, fromSide)
  const toPoint = getSidePoint(to, toSide)
  const p0 = { x: fromPoint.x - bounds.left, y: fromPoint.y - bounds.top }
  const p3 = { x: toPoint.x - bounds.left, y: toPoint.y - bounds.top }

  const distance = Math.hypot(p3.x - p0.x, p3.y - p0.y)
  const controlDistance = Math.max(24, Math.min(120, distance * 0.35))
  const fromVector = sideVector(fromSide)
  const toVector = sideVector(toSide)
  const p1 = {
    x: p0.x + fromVector.x * controlDistance,
    y: p0.y + fromVector.y * controlDistance,
  }
  const p2 = {
    x: p3.x + toVector.x * controlDistance,
    y: p3.y + toVector.y * controlDistance,
  }

  const color = resolveColor(edge.color) || DEFAULT_EDGE_COLOR
  const path = `<path d="M ${fmt(p0.x)} ${fmt(p0.y)} C ${fmt(p1.x)} ${fmt(p1.y)} ${fmt(p2.x)} ${fmt(p2.y)} ${fmt(p3.x)} ${fmt(p3.y)}" fill="none" stroke="${color}" stroke-width="1.6" stroke-opacity="0.8" stroke-linecap="round"/>`
  const parts = [path]

  if (edge.startArrow) {
    parts.push(renderArrowhead(p0, p1, color))
  }
  if (edge.endArrow) {
    parts.push(renderArrowhead(p3, p2, color))
  }
  if (edge.label) {
    const midpoint = {
      x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8,
      y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8,
    }
    parts.push(renderEdgeLabel(edge.label, midpoint))
  }

  return parts.join("")
}

export function generateCanvasEmbedSvg(doc: CanvasDocument): string {
  const { nodes, edges } = doc
  if (nodes.length === 0) {
    return ""
  }

  const bounds = computeBounds(nodes)
  const width = Math.max(1, Math.ceil(bounds.width))
  const height = Math.max(1, Math.ceil(bounds.height))
  const nodeMap = new Map(nodes.map(node => [node.id, node]))

  const groups = nodes.filter(node => node.type === "group")
  const contentNodes = nodes.filter(node => node.type !== "group")

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#f8fafc"/>`,
  ]

  for (const group of groups) {
    parts.push(renderNode(group, bounds))
  }
  for (const edge of edges) {
    parts.push(renderEdge(edge, nodeMap, bounds))
  }
  for (const node of contentNodes) {
    parts.push(renderNode(node, bounds))
  }
  for (const group of groups) {
    const x = group.x - bounds.left
    const y = group.y - bounds.top
    parts.push(renderGroupLabel(group, x, y))
  }

  parts.push("</svg>")
  return parts.join("")
}

function utf8ToBase64(value: string): string {
  if (typeof TextEncoder !== "undefined") {
    const bytes = new TextEncoder().encode(value)
    let binary = ""
    const chunkSize = 0x8000
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
    }
    return btoa(binary)
  }
  // Fallback for environments without TextEncoder.
  return btoa(unescape(encodeURIComponent(value)))
}

export function generateCanvasEmbedDataUrl(doc: CanvasDocument): string {
  const svg = generateCanvasEmbedSvg(doc)
  if (!svg) return ""
  return `data:image/svg+xml;base64,${utf8ToBase64(svg)}`
}
