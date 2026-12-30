import { describe, expect, it } from "vitest"
import {
  buildCanvasFromOutline,
  createEdge,
  createNode,
  estimateNodeHeight,
  estimateNodeWidth,
  layoutCanvas,
  resolveCanvasPath,
  snapCanvasToGrid,
  snapGrid,
  snapGridSize,
  summarizeCanvas,
  validateCanvas,
} from "../mcp/server.mjs"

const dataDir = "/tmp/canvas-data"

describe("canvas mcp 网格对齐", () => {
  it("坐标吸附到 22px 网格", () => {
    expect(snapGrid(7)).toBe(0)
    expect(snapGrid(13)).toBe(22)
    expect(snapGrid(-13)).toBe(-22)
    expect(snapGrid(Number.NaN)).toBe(0)
  })

  it("尺寸向上取整到 22px 网格且不小于一格", () => {
    expect(snapGridSize(96)).toBe(110)
    expect(snapGridSize(264)).toBe(264)
    expect(snapGridSize(4)).toBe(22)
  })

  it("生成与排布出来的节点坐标都落在网格上", () => {
    const built = buildCanvasFromOutline({
      sections: [{ title: "一节", bullets: ["要点一", "要点二", "要点三"] }],
      originX: 47,
      originY: 91,
    })
    const laid = layoutCanvas(built, { originX: 33, originY: 57 })
    for (const node of laid.nodes) {
      expect(node.x % 22).toBe(0)
      expect(node.y % 22).toBe(0)
    }
  })

  it("snapCanvasToGrid 只挪位置、不改尺寸", () => {
    const canvas = snapCanvasToGrid({
      nodes: [{ id: "a", type: "text", x: 7, y: 13, width: 280, height: 96 }],
      edges: [],
    })
    expect(canvas.nodes[0]).toMatchObject({ x: 0, y: 22, width: 280, height: 96 })
  })
})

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
      { title: "目标", bullets: ["上线时间", "验收标准", "负责人"] },
      { title: "风险", bullets: ["人力不足"] },
    ],
    links: [{ from: "目标", to: "风险" }],
  }

  it("生成分组、卡片与分组间连线", () => {
    const canvas = buildCanvasFromOutline(outline)
    const result = validateCanvas(canvas)
    expect(result.errors).toEqual([])

    const groups = canvas.nodes.filter((node: any) => node.type === "group")
    // 只有要点不少于 3 条的列才生成分组框
    expect(groups).toHaveLength(1)
    expect(canvas.edges).toHaveLength(5)
    expect(summarizeCanvas(canvas).nodes).toBe(canvas.nodes.length)
  })

  it("卡片尺寸按内容自适应，短文本得到窄卡片", () => {
    const canvas = buildCanvasFromOutline(outline)
    const cards = canvas.nodes.filter((node: any) => node.type === "text")
    const short = cards.find((node: any) => node.text === "上线时间")
    const long = cards.find((node: any) => node.text === "**项目规划**" || node.text.includes("目标"))

    expect(short.width).toBeLessThan(200)
    expect(short.height).toBeLessThanOrEqual(80)
    expect(long).toBeTruthy()
    expect(cards.every((node: any) => node.width >= 132 && node.width <= 330)).toBe(true)
    // 高度必须是网格单位（22px）的整数倍，才能和背景圆点对齐
    expect(cards.every((node: any) => node.height % 22 === 0)).toBe(true)
  })

  it("声明统一尺寸时所有卡片同宽同高", () => {
    const canvas = buildCanvasFromOutline({ ...outline, cardWidth: 280, cardHeight: 96 })
    const sizes = new Set(
      canvas.nodes.filter((node: any) => node.type === "text").map((node: any) => `${node.width}x${node.height}`),
    )
    expect([...sizes]).toEqual(["280x96"])
  })

  it("声明 uniform 时用默认宽度并取内容最高值", () => {
    const canvas = buildCanvasFromOutline({ ...outline, uniform: true })
    const cards = canvas.nodes.filter((node: any) => node.type === "text")
    const sizes = new Set(cards.map((node: any) => `${node.width}x${node.height}`))
    expect(sizes.size).toBe(1)
    expect(cards[0].width).toBe(264)
  })

  it("尺寸估算随文本长度变化", () => {
    const shortWidth = estimateNodeWidth("短")
    const longWidth = estimateNodeWidth("这是一段明显更长的说明文字，用来验证卡片会变宽")
    expect(shortWidth).toBe(132)
    expect(longWidth).toBeGreaterThan(shortWidth)
    // 一行 = 上下留白 22 + 行高 22 = 44（两个网格单位）
    expect(estimateNodeHeight("一行", 200)).toBe(44)
    expect(estimateNodeHeight("很长的文本".repeat(20), 160)).toBeGreaterThan(44)
    expect(estimateNodeHeight("这是一段会在 160 宽卡片里折成多行的说明文字", 160)).toBe(88)
    // 高度按行数整格增长：两行 66、三行 88
    expect(estimateNodeHeight("一二三四五六七八九十", 132)).toBe(66)
  })

  it("排布后分组包住成员且卡片互不重叠", () => {
    const canvas = layoutCanvas(buildCanvasFromOutline(outline))
    const groups = canvas.nodes.filter((node: any) => node.type === "group")
    const cards = canvas.nodes.filter((node: any) => node.type === "text")
    expect(cards.length).toBeGreaterThan(0)

    for (const group of groups) {
      const members = cards.filter((card: any) => {
        const centerX = card.x + card.width / 2
        const centerY = card.y + card.height / 2
        return centerX >= group.x && centerX <= group.x + group.width
          && centerY >= group.y && centerY <= group.y + group.height
      })
      expect(members.length).toBeGreaterThanOrEqual(3)
    }

    for (let i = 0; i < cards.length; i += 1) {
      for (let j = i + 1; j < cards.length; j += 1) {
        const a = cards[i]
        const b = cards[j]
        const separated = a.x + a.width <= b.x
          || b.x + b.width <= a.x
          || a.y + a.height <= b.y
          || b.y + b.height <= a.y
        expect(separated).toBe(true)
      }
    }
  })
})
