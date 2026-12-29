import { describe, expect, it } from "vitest"
import {
  buildCanvasFromOutline,
  createEdge,
  createNode,
  layoutCanvas,
  resolveCanvasPath,
  summarizeCanvas,
  validateCanvas,
} from "../mcp/server.mjs"

const dataDir = "/tmp/canvas-data"

describe("canvas mcp 路径解析", () => {
  it("把 / 开头视为 data 相对路径并补上扩展名", () => {
    expect(resolveCanvasPath("/项目/计划.canvas", dataDir)).toBe("/tmp/canvas-data/项目/计划.canvas")
    expect(resolveCanvasPath("项目/计划.canvas", dataDir)).toBe("/tmp/canvas-data/项目/计划.canvas")
  })

  it("拒绝越界路径、空路径与非画布扩展名", () => {
    expect(() => resolveCanvasPath("../etc/passwd.canvas", dataDir)).toThrow()
    expect(() => resolveCanvasPath("", dataDir)).toThrow()
    expect(() => resolveCanvasPath("/项目/计划.md", dataDir)).toThrow()
  })
})

describe("canvas mcp 结构校验", () => {
  it("接受合法的节点与边", () => {
    const canvas = {
      version: "1.0-1.0",
      nodes: [
        createNode("a", "text", 0, 0, 260, 120, "甲"),
        createNode("b", "text", 300, 0, 260, 120, "乙"),
      ],
      edges: [createEdge("e1", "a", "right", "b", "left")],
    }
    const result = validateCanvas(canvas)
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
  })

  it("报告重复 id、悬空边与非法颜色", () => {
    const canvas = {
      version: "1.0-1.0",
      nodes: [
        createNode("a", "text", 0, 0, 260, 120, "甲", "1"),
        createNode("a", "text", 0, 0, 260, 120, "重复"),
        createNode("c", "text", 0, 0, 260, 120, "丙", "9"),
      ],
      edges: [createEdge("e1", "a", "right", "missing", "left")],
    }
    const result = validateCanvas(canvas)
    expect(result.valid).toBe(false)
    const messages = result.errors.map((error: { message: string }) => error.message).join("\n")
    expect(messages).toContain("duplicated")
    expect(messages).toContain("missing")
    expect(messages).toContain("color is invalid")
  })
})

describe("canvas mcp 大纲生成与排布", () => {
  const outline = {
    title: "项目规划",
    sections: [
      { title: "目标", bullets: ["上线时间", "验收标准"] },
      { title: "风险", bullets: ["人力不足"] },
    ],
    links: [{ from: "目标", to: "风险" }],
  }

  it("生成分组、卡片与分组间连线", () => {
    const canvas = buildCanvasFromOutline(outline)
    const result = validateCanvas(canvas)
    expect(result.errors).toEqual([])

    const groups = canvas.nodes.filter((node: any) => node.type === "group")
    expect(groups).toHaveLength(2)
    expect(canvas.edges).toHaveLength(4)
    expect(summarizeCanvas(canvas).nodes).toBe(canvas.nodes.length)
  })

  it("排布后每张卡片仍落在所属分组内", () => {
    const canvas = layoutCanvas(buildCanvasFromOutline(outline))
    const groups = canvas.nodes.filter((node: any) => node.type === "group")
    const cards = canvas.nodes.filter((node: any) => node.type === "text")
    expect(cards.length).toBeGreaterThan(0)

    for (const card of cards) {
      const centerX = card.x + card.width / 2
      const centerY = card.y + card.height / 2
      const owner = groups.find((group: any) =>
        centerX >= group.x
        && centerX <= group.x + group.width
        && centerY >= group.y
        && centerY <= group.y + group.height)
      expect(owner).toBeTruthy()
    }
  })
})
