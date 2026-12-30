import {
  describe,
  expect,
  it,
  vi,
} from "vitest"
import {
  parseCanvasPathAttr,
  rewriteCanvasReferenceKramdown,
  rewriteCanvasReferences,
  type CanvasReferenceRewriteDeps,
} from "@/canvas/canvas-embed-references"

describe("canvas 内嵌引用修复", () => {
  it("解析 IAL 中的 custom-canvas-path（双引号、单引号、无引号）", () => {
    expect(parseCanvasPathAttr('{: custom-canvas-path="/data/a.canvas"}')).toEqual(["/data/a.canvas"])
    expect(parseCanvasPathAttr(`{: custom-canvas-path='/data/b.canvas' }`)).toEqual(["/data/b.canvas"])
    expect(parseCanvasPathAttr("{: custom-canvas-path=/data/c.canvas}")).toEqual(["/data/c.canvas"])
    expect(parseCanvasPathAttr('{: id="20240101" }')).toEqual([])
    expect(parseCanvasPathAttr("")).toEqual([])
  })

  it("链接块重命名后同时更新 href 与链接文字", () => {
    const kramdown = '[旧画布.canvas](/data/storage/petal/siyuan-canvas/旧画布.canvas)\n{: custom-canvas-path="/data/storage/petal/siyuan-canvas/旧画布.canvas"}'
    const next = rewriteCanvasReferenceKramdown(kramdown, {
      newPath: "/data/storage/petal/siyuan-canvas/新画布.canvas",
      oldPath: "/data/storage/petal/siyuan-canvas/旧画布.canvas",
    })

    expect(next).toContain("[新画布.canvas](/data/storage/petal/siyuan-canvas/新画布.canvas)")
    expect(next).toContain('custom-canvas-path="/data/storage/petal/siyuan-canvas/新画布.canvas"')
    expect(next).not.toContain("旧画布")
  })

  it("图片嵌入块同步 alt 与 title，且不破坏图片地址", () => {
    const kramdown = '![旧画布](/assets/旧画布.svg "旧画布")\n{: custom-canvas-path="/data/旧画布.canvas"}'
    const next = rewriteCanvasReferenceKramdown(kramdown, {
      newPath: "/data/新画布.canvas",
      oldPath: "/data/旧画布.canvas",
    })

    expect(next).toContain("![新画布](/assets/旧画布.svg \"新画布\")")
    expect(next).toContain('custom-canvas-path="/data/新画布.canvas"')
  })

  it("路径未命中时保持原文", () => {
    const kramdown = "普通段落，没有画布引用"
    expect(rewriteCanvasReferenceKramdown(kramdown, {
      newPath: "/data/新.canvas",
      oldPath: "/data/旧.canvas",
    })).toBe(kramdown)
    expect(rewriteCanvasReferenceKramdown("", {
      newPath: "/data/新.canvas",
      oldPath: "/data/旧.canvas",
    })).toBe("")
  })

  function createDeps(rows: any[], kramdownById: Record<string, string>) {
    const updates: Array<{ id: string, kramdown: string }> = []
    const attrs: Array<{ attrs: Record<string, string>, id: string }> = []
    const deps: CanvasReferenceRewriteDeps = {
      getBlockKramdown: vi.fn(async (id: string) => ({ kramdown: kramdownById[id] ?? "" })),
      setBlockAttrs: vi.fn(async (id: string, attrsValue: Record<string, string>) => {
        attrs.push({ attrs: attrsValue, id })
        return {}
      }),
      sql: vi.fn(async () => rows),
      updateBlock: vi.fn(async (markdown: string, id: string) => {
        updates.push({ id, kramdown: markdown })
        return {}
      }),
    }
    return { attrs, deps, updates }
  }

  it("按 custom-canvas-path 定位块，更新 Markdown 与属性并统计失败", async () => {
    const { attrs, deps, updates } = createDeps(
      [
        { id: "block-hit", ial: '{: custom-canvas-path="/data/旧.canvas"}' },
        { id: "block-other", ial: '{: custom-canvas-path="/data/别的.canvas"}' },
        { id: "block-broken", ial: '{: custom-canvas-path="/data/旧.canvas"}' },
      ],
      {
        "block-hit": '[旧.canvas](/data/旧.canvas)\n{: custom-canvas-path="/data/旧.canvas"}',
        "block-broken": '[旧.canvas](/data/旧.canvas)',
      },
    )
    const failing = deps.updateBlock
    deps.updateBlock = vi.fn(async (markdown: string, id: string) => {
      if (id === "block-broken") throw new Error("boom")
      return failing(markdown, id)
    })

    const result = await rewriteCanvasReferences(
      [{ newPath: "/data/新.canvas", oldPath: "/data/旧.canvas" }],
      deps,
    )

    expect(result).toEqual({ failed: 1, updated: 1 })
    expect(updates).toHaveLength(1)
    expect(updates[0]).toEqual({
      id: "block-hit",
      kramdown: '[新.canvas](/data/新.canvas)\n{: custom-canvas-path="/data/新.canvas"}',
    })
    expect(attrs).toEqual([{ attrs: { "custom-canvas-path": "/data/新.canvas" }, id: "block-hit" }])
    // 指向其它文件的块不应被改动
    expect(updates.some(item => item.id === "block-other")).toBe(false)
  })

  it("映射为空或 SQL 失败时安全返回", async () => {
    const { deps } = createDeps([], {})
    expect(await rewriteCanvasReferences([], deps)).toEqual({ failed: 0, updated: 0 })

    deps.sql = vi.fn(async () => {
      throw new Error("sql failed")
    })
    expect(await rewriteCanvasReferences(
      [{ newPath: "/data/新.canvas", oldPath: "/data/旧.canvas" }],
      deps,
    )).toEqual({ failed: 0, updated: 0 })
  })
})
