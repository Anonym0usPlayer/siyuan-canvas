import { describe, expect, it } from "vitest"
import { buildCanvasSkillMarkdown } from "@/canvas/ai-canvas-skill"
import {
  NODE_MAX_HEIGHT,
  NODE_MAX_WIDTH,
  NODE_MIN_WIDTH,
  NODE_WIDE_MAX_WIDTH,
  TOOLS,
} from "../mcp/server.mjs"

const skill = buildCanvasSkillMarkdown()

describe("Canvas 技能文档与 MCP 服务器同步", () => {
  it("技能文档介绍 MCP 暴露的每一个工具", () => {
    const names = TOOLS.map(tool => tool.name)
    expect(names.length).toBe(6)
    for (const name of names) {
      expect(skill).toContain(`\`${name}\``)
    }
  })

  it("技能文档的卡片尺寸范围和服务器常量一致", () => {
    expect(skill).toContain(`${NODE_MIN_WIDTH}-${NODE_MAX_WIDTH}`)
    expect(skill).toContain(`${NODE_WIDE_MAX_WIDTH}`)
    expect(skill).toContain(`${NODE_MAX_HEIGHT}`)
  })

  it("技能文档给出 build → validate → layout → write 的标准顺序", () => {
    const flow = skill.slice(skill.indexOf("## 标准流程"))
    const order = ["canvas_build", "canvas_validate", "canvas_layout", "canvas_write"]
    const positions = order.map(name => flow.indexOf(`\`${name}\``))
    expect(positions.every(index => index >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it("技能文档说明卡片正文支持 Markdown 排版", () => {
    expect(skill).toContain("Markdown")
    expect(skill).toMatch(/表格|脚注|任务列表/)
  })

  it("技能文档说明任务列表可用、表格与脚注会破坏排版", () => {
    expect(skill).toContain("- [ ]")
    expect(skill).toContain("- [x]")
    expect(skill).toMatch(/表格与脚注/)
  })

  it("技能文档要求卡片坐标与尺寸落在 22px 网格上", () => {
    expect(skill).toMatch(/22 的倍数/)
    expect(skill).toContain("`x`/`y`")
  })

  it("技能文档提示写入后已打开的画布会自动刷新", () => {
    expect(skill).toContain("自动刷新")
  })
})
