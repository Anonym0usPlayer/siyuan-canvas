import { describe, expect, it } from "vitest"
import {
  CANVAS_MCP_DEFAULT_CANVAS_DIRECTORY,
  buildCanvasMcpServerEntry,
  canvasMcpServerMatchesContext,
  resolveCanvasMcpRoot,
} from "../src/canvas/mcp-tools-register"

const workspace = "/Users/Lord/Vault/笔记"

describe("canvas mcp 根目录解析", () => {
  it("默认根目录是插件画布目录，而不是工作空间 data", () => {
    expect(resolveCanvasMcpRoot({ pluginName: "siyuan-canvas", workspaceDir: workspace, platform: "posix" }))
      .toBe(`${workspace}/data/storage/petal/siyuan-canvas`)
    expect(CANVAS_MCP_DEFAULT_CANVAS_DIRECTORY).toBe("/data/storage/petal/siyuan-canvas")
  })

  it("支持自定义工作空间相对画布目录", () => {
    expect(resolveCanvasMcpRoot({
      canvasDirectory: "/data/storage/petal/my-canvas/",
      pluginName: "siyuan-canvas",
      platform: "posix",
      workspaceDir: workspace,
    })).toBe(`${workspace}/data/storage/petal/my-canvas`)
  })

  it("磁盘绝对路径原样使用", () => {
    expect(resolveCanvasMcpRoot({
      canvasDirectory: "/Volumes/Data/canvas",
      pluginName: "siyuan-canvas",
      platform: "posix",
      workspaceDir: workspace,
    })).toBe("/Volumes/Data/canvas")
  })

  it("Windows 平台使用反斜杠拼接", () => {
    expect(resolveCanvasMcpRoot({
      canvasDirectory: "/data/storage/petal/siyuan-canvas",
      pluginName: "siyuan-canvas",
      platform: "windows",
      workspaceDir: "D:\\MyVault",
    })).toBe("D:\\MyVault\\data\\storage\\petal\\siyuan-canvas")
  })
})

describe("canvas mcp 服务器条目", () => {
  it("把画布根目录写进 SIYUAN_CANVAS_ROOT", () => {
    const entry = buildCanvasMcpServerEntry({ pluginName: "siyuan-canvas", platform: "posix", workspaceDir: workspace })
    expect(entry.env.SIYUAN_CANVAS_ROOT).toBe(`${workspace}/data/storage/petal/siyuan-canvas`)
    expect(entry.env).not.toHaveProperty("SIYUAN_CANVAS_DATA_DIR")
    expect(entry.args[0]).toBe(`${workspace}/data/plugins/siyuan-canvas/mcp/start.sh`)
  })

  it("旧版本（根目录指向 data）会被判定为需要重注册", () => {
    const stale = buildCanvasMcpServerEntry({
      canvasDirectory: "/data",
      pluginName: "siyuan-canvas",
      platform: "posix",
      workspaceDir: workspace,
    })
    expect(canvasMcpServerMatchesContext(stale, {
      pluginName: "siyuan-canvas",
      platform: "posix",
      workspaceDir: workspace,
    })).toBe(false)
    expect(canvasMcpServerMatchesContext(stale, {
      canvasDirectory: "/data",
      pluginName: "siyuan-canvas",
      platform: "posix",
      workspaceDir: workspace,
    })).toBe(true)
  })
})
