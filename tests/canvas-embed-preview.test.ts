import { describe, expect, it } from "vitest"
import { generateCanvasEmbedSvg, generateCanvasEmbedDataUrl } from "@/canvas/canvas-embed-preview"
import type { CanvasDocument } from "@/canvas/types"

function makeDoc(overrides?: Partial<CanvasDocument>): CanvasDocument {
  return {
    nodes: [],
    edges: [],
    ...overrides,
  }
}

function decodeDataUrl(dataUrl: string): string {
  const base64 = dataUrl.split(",")[1] || ""
  const binary = atob(base64)
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

describe("generateCanvasEmbedSvg", () => {
  it("returns empty string for empty document", () => {
    expect(generateCanvasEmbedSvg(makeDoc())).toBe("")
  })

  it("generates an SVG sized from the canvas bounds", () => {
    const doc = makeDoc({
      nodes: [
        { id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: "hello" },
        { id: "n2", type: "text", x: 300, y: 100, width: 100, height: 50, text: "world" },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    expect(svg).toContain("<svg")
    expect(svg).toContain("</svg>")
    expect(svg).toContain("xmlns=")
    expect(svg).toContain('viewBox="0 0 464 214"')
    expect(svg).toContain('width="464" height="214"')
    expect(svg).toContain('fill="#f8fafc"')
  })

  it("renders node text and strips markdown formatting", () => {
    const doc = makeDoc({
      nodes: [
        {
          id: "n1",
          type: "text",
          x: 0,
          y: 0,
          width: 260,
          height: 160,
          text: "### 标题\n**正文** 与 `代码`\nA & B",
        },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    expect(svg).toContain(">标题</tspan>")
    expect(svg).toContain(">正文 与 代码</tspan>")
    expect(svg).toContain(">A &amp; B</tspan>")
    expect(svg).toContain('font-weight="700"')
    expect(svg).not.toContain("###")
    expect(svg).not.toContain("**")
  })

  it("wraps long text and truncates lines that do not fit", () => {
    const doc = makeDoc({
      nodes: [
        {
          id: "n1",
          type: "text",
          x: 0,
          y: 0,
          width: 120,
          height: 55,
          text: "这是一段非常长的中文内容，用来验证自动换行和超出高度时的省略号截断。",
        },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    const tspans = svg.match(/<tspan/g) || []
    expect(tspans.length).toBeGreaterThanOrEqual(2)
    expect(svg).toContain("…")
  })

  it("renders edges as curves with arrowheads and labels", () => {
    const doc = makeDoc({
      nodes: [
        { id: "n1", type: "text", x: 0, y: 0, width: 100, height: 100, text: "a" },
        { id: "n2", type: "text", x: 300, y: 0, width: 100, height: 100, text: "b" },
      ],
      edges: [
        {
          id: "e1",
          fromNode: "n1",
          fromSide: "right",
          startArrow: true,
          toNode: "n2",
          toSide: "left",
          endArrow: true,
          label: "说明",
        },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    expect(svg).toContain("<path")
    expect(svg).toContain(" C ")
    expect((svg.match(/<polygon/g) || []).length).toBe(2)
    expect(svg).toContain(">说明</text>")
  })

  it("renders group nodes behind content with a label", () => {
    const doc = makeDoc({
      nodes: [
        { id: "n1", type: "text", x: 50, y: 50, width: 100, height: 60, text: "t" },
        { id: "g1", type: "group", x: 0, y: 0, width: 400, height: 300, label: "分组" },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    expect(svg).toContain('fill-opacity="0.55"')
    expect(svg).toContain('stroke-dasharray="6 5"')
    expect(svg).toContain(">分组</text>")
    expect(svg.indexOf("分组")).toBeGreaterThan(svg.indexOf(">t</tspan>"))
  })

  it("renders multiple node types with their own colors", () => {
    const doc = makeDoc({
      nodes: [
        { id: "t1", type: "text", x: 0, y: 0, width: 100, height: 80, text: "t", color: "4" },
        { id: "f1", type: "file", x: 200, y: 0, width: 180, height: 80, file: "docs/readme.md" },
        { id: "l1", type: "link", x: 0, y: 200, width: 180, height: 80, url: "https://example.com" },
        { id: "q1", type: "query", x: 220, y: 200, width: 180, height: 80, sql: "SELECT 1" },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    const rectCount = (svg.match(/<rect/g) || []).length
    expect(rectCount).toBe(5) // 4 nodes + 1 background
    expect(svg).toContain('stroke="#22c55e"')
    expect(svg).toContain(">readme.md</tspan>")
    expect(svg).toContain(">https://example.com</tspan>")
    expect(svg).toContain(">SELECT 1</tspan>")
  })

  it("skips edges referencing missing nodes", () => {
    const doc = makeDoc({
      nodes: [
        { id: "n1", type: "text", x: 0, y: 0, width: 100, height: 100, text: "a" },
      ],
      edges: [
        { id: "e1", fromNode: "n1", fromSide: "right", toNode: "missing", toSide: "left" },
      ],
    })
    const svg = generateCanvasEmbedSvg(doc)
    expect(svg).not.toContain("<path")
    expect(svg).not.toContain("<polygon")
  })
})

describe("generateCanvasEmbedDataUrl", () => {
  it("returns empty string for empty document", () => {
    expect(generateCanvasEmbedDataUrl(makeDoc())).toBe("")
  })

  it("returns a valid UTF-8 data URL for Chinese content", () => {
    const doc = makeDoc({
      nodes: [
        { id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: "中文预览" },
      ],
    })
    const url = generateCanvasEmbedDataUrl(doc)
    expect(url).toMatch(/^data:image\/svg\+xml;base64,/)
    const decoded = decodeDataUrl(url)
    expect(decoded).toContain(">中文预览</tspan>")
    expect(decoded).toBe(generateCanvasEmbedSvg(doc))
  })
})
