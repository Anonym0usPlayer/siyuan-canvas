import {
  describe,
  expect,
  it,
} from "vitest"

import {
  createDefaultCanvasPluginData,
  createDefaultCanvasPluginSettings,
  normalizeCanvasPluginData,
  rememberRecentCanvasFile,
} from "@/canvas/plugin-data"

describe("canvas plugin data", () => {
  it("provides default settings for canvas persistence", () => {
    const data = createDefaultCanvasPluginData()

    expect(data.settings.detectExternalChanges).toBe(true)
    expect("recentFilesLimit" in data.settings).toBe(false)
    expect(data.settings.showCanvasThumbnails).toBe(false)
    expect(data.settings.showNodeHeader).toBe(true)
    expect(data.settings.showDragAlignmentGuides).toBe(false)
    expect(data.settings.enableRelationHighlightOnSelect).toBe(false)
    expect(data.settings.presentationAutoRatio).toBe(true)
    expect(data.settings.presentationMaskOpacity).toBe(60)
    expect(data.settings.autoCreateTextCardOnDrag).toBe(false)
    expect(data.recentFiles).toEqual([])
    expect(data.ui.inspectorSections).toEqual({
      createEdge: true,
      document: true,
      edge: true,
      node: true,
      nodeEdges: true,
      recent: true,
      selection: true,
    })
  })

  it("defaults to automatic external refresh and shows the first-run guide", () => {
    const data = createDefaultCanvasPluginData()

    expect(data.settings.externalRefreshMode).toBe("auto")
    expect(data.ui.firstRunGuideDismissed).toBe(false)
  })

  it("normalizes external refresh mode and first-run guide state", () => {
    expect(normalizeCanvasPluginData({
      settings: { externalRefreshMode: "notify" },
      ui: { firstRunGuideDismissed: true },
      version: 1,
    })).toMatchObject({
      settings: { externalRefreshMode: "notify" },
      ui: { firstRunGuideDismissed: true },
    })

    expect(normalizeCanvasPluginData({
      settings: { externalRefreshMode: "bad" },
      ui: { firstRunGuideDismissed: "yes" },
      version: 1,
    })).toMatchObject({
      settings: { externalRefreshMode: "auto" },
      ui: { firstRunGuideDismissed: false },
    })
  })

  it("deduplicates and caps recent canvas files", () => {
    let data = createDefaultCanvasPluginData()

    for (let index = 1; index <= 10; index++) {
      data = rememberRecentCanvasFile(data, {
        openedAt: `2026-04-08T10:${String(index).padStart(2, "0")}:00.000Z`,
        path: `/data/storage/siyuan-canvas/file-${index}.canvas`,
        sourceType: "workspace",
        title: `file-${index}.canvas`,
      })
    }
    data = rememberRecentCanvasFile(data, {
      openedAt: "2026-04-08T10:11:00.000Z",
      path: "/data/storage/siyuan-canvas/file-5.canvas",
      sourceType: "workspace",
      title: "file-5.canvas",
    })

    expect(data.recentFiles).toHaveLength(8)
    expect(data.recentFiles.map((item) => item.path)).toEqual([
      "/data/storage/siyuan-canvas/file-5.canvas",
      "/data/storage/siyuan-canvas/file-10.canvas",
      "/data/storage/siyuan-canvas/file-9.canvas",
      "/data/storage/siyuan-canvas/file-8.canvas",
      "/data/storage/siyuan-canvas/file-7.canvas",
      "/data/storage/siyuan-canvas/file-6.canvas",
      "/data/storage/siyuan-canvas/file-4.canvas",
      "/data/storage/siyuan-canvas/file-3.canvas",
    ])
  })

  it("ignores the removed recentFilesLimit setting from persisted data", () => {
    const data = normalizeCanvasPluginData({
      recentFiles: [],
      settings: {
        recentFilesLimit: 2,
      },
      version: 1,
    })

    expect("recentFilesLimit" in data.settings).toBe(false)
  })

  it("normalizes missing or invalid persisted inspector UI state", () => {
    const data = normalizeCanvasPluginData({
      recentFiles: [],
      settings: {},
      ui: {
        inspectorSections: {
          createEdge: false,
          document: "bad",
        },
      },
      version: 1,
    })

    expect(data.ui.inspectorSections).toEqual({
      createEdge: false,
      document: true,
      edge: true,
      node: true,
      nodeEdges: true,
      recent: true,
      selection: true,
    })
    expect(data.settings.showCanvasThumbnails).toBe(false)
    expect(data.settings.showNodeHeader).toBe(true)
    expect(data.settings.showDragAlignmentGuides).toBe(false)
  })

  it("normalizes drag alignment guide setting", () => {
    expect(normalizeCanvasPluginData({
      settings: {
        showDragAlignmentGuides: false,
      },
      version: 1,
    }).settings.showDragAlignmentGuides).toBe(false)

    expect(normalizeCanvasPluginData({
      settings: {
        showDragAlignmentGuides: "bad",
      },
      version: 1,
    }).settings.showDragAlignmentGuides).toBe(false)
  })

  it("normalizes autoCreateTextCardOnDrag setting", () => {
    expect(normalizeCanvasPluginData({
      settings: {
        autoCreateTextCardOnDrag: false,
      },
      version: 1,
    }).settings.autoCreateTextCardOnDrag).toBe(false)

    expect(normalizeCanvasPluginData({
      settings: {
        autoCreateTextCardOnDrag: true,
      },
      version: 1,
    }).settings.autoCreateTextCardOnDrag).toBe(true)

    expect(normalizeCanvasPluginData({
      settings: {
        autoCreateTextCardOnDrag: "invalid",
      },
      version: 1,
    }).settings.autoCreateTextCardOnDrag).toBe(false)
  })
})

describe("colorTheme in plugin settings", () => {
  it("default settings include colorTheme as classic", () => {
    const settings = createDefaultCanvasPluginSettings()
    expect(settings.colorTheme).toBe("classic")
  })

  it("normalizes valid colorTheme", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: { colorTheme: "earth" },
    })
    expect(data.settings.colorTheme).toBe("earth")
  })

  it("falls back to classic for invalid colorTheme", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: { colorTheme: "invalid" },
    })
    expect(data.settings.colorTheme).toBe("classic")
  })

  it("falls back to classic when colorTheme is missing", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {},
    })
    expect(data.settings.colorTheme).toBe("classic")
  })
})

describe("presentation settings normalization", () => {
  it("normalizes valid presentation settings", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {
        presentationAutoRatio: false,
        presentationMaskOpacity: 45,
      },
    })
    expect(data.settings.presentationAutoRatio).toBe(false)
    expect(data.settings.presentationMaskOpacity).toBe(45)
  })

  it("falls back to default for invalid presentation settings", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {
        presentationAutoRatio: "not-a-boolean",
        presentationMaskOpacity: 150, // out of range 0-100
      },
    })
    expect(data.settings.presentationAutoRatio).toBe(true) // default
    expect(data.settings.presentationMaskOpacity).toBe(60) // default
  })
})

describe("AI protocol settings normalization", () => {
  it("defaults to the SiYuan provider protocol", () => {
    const data = createDefaultCanvasPluginData()
    expect(data.settings.aiProtocol).toBe("siyuan")
    expect(data.settings.aiSiyuanProvider).toBe("")
  })

  it("keeps explicit valid protocols and trims the SiYuan provider", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {
        aiProtocol: "anthropic-messages",
        aiSiyuanProvider: "  deepseek  ",
      },
    })
    expect(data.settings.aiProtocol).toBe("anthropic-messages")
    expect(data.settings.aiSiyuanProvider).toBe("deepseek")
  })

  it("migrates legacy custom API settings to Chat Completions", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {
        aiBaseUrl: "https://example.com/v1",
        aiApiKey: "sk-test",
        aiModel: "legacy-model",
      },
    })
    expect(data.settings.aiProtocol).toBe("openai")
  })

  it("keeps SiYuan protocol when only the legacy provider field is openai", () => {
    const data = normalizeCanvasPluginData({
      version: 1,
      settings: {
        aiProvider: "openai",
      },
    })
    expect(data.settings.aiProtocol).toBe("siyuan")
  })
})
