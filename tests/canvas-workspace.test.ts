/* @vitest-environment jsdom */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { mount } from "@vue/test-utils"
import {
  nextTick,
  reactive,
  ref,
} from "vue"
import zhCN from "@/i18n/zh_CN.json"

vi.mock("@/canvas/help-dialog", () => ({
  openHelpDialog: vi.fn(),
}))

beforeEach(() => {
  // 自定义颜色会写入 localStorage，跨用例/跨进程（--localstorage-file）残留会让色板状态不确定
  localStorage.removeItem("siyuan-canvas-last-custom-color")
})

import { openHelpDialog } from "@/canvas/help-dialog"

import CanvasWorkspace from "@/components/canvas/CanvasWorkspace.vue"

let currentEditor: Record<string, any>

vi.mock("@/canvas/use-canvas-editor", () => ({
  useCanvasEditor: () => currentEditor,
}))

function createTextNode(overrides: Record<string, unknown> = {}) {
  return {
    id: "text-1",
    type: "text",
    text: "### 定义\n\n- 从有限的例子中找出规律",
    x: 0,
    y: 0,
    width: 320,
    height: 180,
    ...overrides,
  }
}

function createLinkNode(overrides: Record<string, unknown> = {}) {
  return {
    id: "link-1",
    type: "link",
    url: "https://example.com",
    x: 0,
    y: 0,
    width: 320,
    height: 180,
    ...overrides,
  }
}

function createGroupNode(overrides: Record<string, unknown> = {}) {
  return {
    id: "group-1",
    type: "group",
    label: "意义为什么好好说话是一件很困难很复杂的事？",
    x: 0,
    y: 0,
    width: 480,
    height: 240,
    ...overrides,
  }
}

function createEditorMock(node = createTextNode()) {
  return reactive({
    addNode: vi.fn(),
    activateNode: vi.fn(),
    activateCanvasSurface: vi.fn(),
    applySelectionColor: vi.fn(),
    applySelectionLayout: vi.fn(),
    alignmentGuides: {
      guides: [],
      visible: false,
    },
    board: ref({
      height: 4200,
      left: -2800,
      top: -2100,
      width: 5600,
    }),
    bottomToolbarVisible: false,
    canDelete: false,
    canRefreshSelectedSiyuanNode: false,
    centerSelectionInViewport: vi.fn(),
    centerEdgeInViewport: vi.fn(),
    closeFilePickerDialog: vi.fn(),
    closeSelectionPopover: vi.fn(),
    closeEdgePopover: vi.fn(),
    filePickerDialog: {
      groups: {
        blocks: [],
        canvases: [],
        documents: [],
        images: [],
      },
      query: "",
      visible: false,
    },
    createGroupFromSelection: vi.fn(),
    connectionDraft: {
      toX: 0,
      toY: 0,
      visible: false,
    },
    deactivateCanvasSurface: vi.fn(),
    deleteSelection: vi.fn(),
    displayNodes: [node],
    edgeColorOptions: ["1", "2", "3"],
    edgeLabelDraft: "",
    edgeLabelEditorPosition: null,
    edgeReconnectDraft: {
      edgeId: "",
      endpoint: "",
      targetNodeId: "",
      targetSide: "",
      toX: 0,
      toY: 0,
      visible: false,
    },
    edgeToolbar: {
      placement: "top",
      visible: false,
      x: 0,
      y: 0,
    },
    edgeToolbarPopover: "closed",
    exportCanvas: vi.fn(),
    exportCanvasPng: vi.fn(),
    fileInputRef: ref<HTMLInputElement>(),
    getConnectionDraftPath: vi.fn(() => ""),
    getEdgeReconnectDraftPath: vi.fn(() => ""),
    getEdgeLabelPosition: vi.fn(() => ({ x: 0, y: 0 })),
    getEdgePath: vi.fn(() => ""),
    getFileNodePreview: vi.fn(() => ({
      badge: "doc",
      detail: "",
      headline: "",
      helper: "",
      kind: "file",
      imageSrc: "",
    })),
    getPluginSettings: vi.fn(() => ({
      showCanvasThumbnails: false,
      showNodeHeader: true,
    })),
    getNodeStyle: vi.fn(() => ({
      height: "180px",
      left: "0px",
      top: "0px",
      width: "320px",
    })),
    getNodeTitle: vi.fn((candidate: any) => candidate.text || candidate.label || candidate.url || candidate.id || "Text"),
    getRenderedMarkdown: vi.fn((text: string) => `<p>${text}</p>`),
    handleNodePointerDown: vi.fn(),
    handleStageWheel: vi.fn(),
    isConnectionTarget: vi.fn(() => false),
    isRelatedEdge: vi.fn(() => false),
    isRelatedNode: vi.fn(() => false),
    importCanvas: vi.fn(),
    inspectorExpanded: true,
    inspectorSectionState: {
      createEdge: true,
      document: true,
      edge: true,
      node: true,
      recent: true,
      selection: true,
    },
    loadConflictVersion: vi.fn(),
    newCanvas: vi.fn(),
    openFilePickerDialog: vi.fn(),
    openRecentFile: vi.fn(),
    openPath: vi.fn(),
    openRecentPath: vi.fn(),
    openSettings: vi.fn(),
    openWorkspacePath: vi.fn(),
    overwriteConflictVersion: vi.fn(),
    recentFiles: [],
    searchDecorations: [],
    refreshSelectedSiyuanNode: vi.fn(),
    resetViewport: vi.fn(),
    save: vi.fn(),
    selectedEdgeHandlePositions: null,
    selectEdge: vi.fn(),
    selectedEdge: null,
    selectedEdgeDirectionMode: "single",
    selectedNode: node,
    selectedNodeCount: 1,
    selectionBox: {
      height: 0,
      visible: false,
      width: 0,
      x: 0,
      y: 0,
    },
    selectionColors: ["1", "2", "3"],
    selectionLayoutActions: [
      { action: "left-align", label: "Left align" },
      { action: "arrange-row", label: "Arrange row" },
    ],
    selectionToolbar: {
      placement: "top",
      visible: false,
      x: 0,
      y: 0,
    },
    selectionToolbarPopover: "closed",
    selectNode: vi.fn(),
    setSelectionToolbarSize: vi.fn(),
    setEdgeToolbarSize: vi.fn(),
    sides: ["top", "right", "bottom", "left"],
    stageRef: ref<HTMLElement>(),
    startEdgeEndpointDrag: vi.fn(),
    startEdgeLabelEditing: vi.fn(),
    startConnectionDrag: vi.fn(),
    startCornerResize: vi.fn(),
    startPan: vi.fn(),
    startResize: vi.fn(),
    state: {
      conflict: null,
      document: {
        edges: [],
        nodes: [node],
      },
      filePath: "",
      isDirty: false,
      issues: {
        errors: [],
        warnings: [],
      },
      selectedEdgeId: "",
      selectedNodeIds: [],
    },
    suggestedFilename: "Untitled.canvas",
    submitEdgeLabelEditing: vi.fn(),
    cancelEdgeLabelEditing: vi.fn(),
    toggleInspector: vi.fn(),
    toggleInspectorSection: vi.fn(),
    toggleEdgePopover: vi.fn(),
    toggleSelectionPopover: vi.fn(),
    triggerImport: vi.fn(),
    updateEditingEdgeLabel: vi.fn(),
    updateSelectedEdgeDirection: vi.fn(),
    applyEdgeColor: vi.fn(),
    updateFilePickerQuery: vi.fn(),
    updateEdgeField: vi.fn(),
    updateEdgeSide: vi.fn(),
    updateNodeField: vi.fn(),
    updateNumericNodeField: vi.fn(),
    updateTextNodeContent: vi.fn(),
    convertTextToLink: vi.fn(),
    convertLinkToText: vi.fn(),
    workspaceDocuments: [],
    viewport: {
      scale: 1,
      x: 0,
      y: 0,
    },
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    zoomToActualSize: vi.fn(),
    presentation: {
      isActive: false,
      isPlaying: false,
      currentNodeId: null,
      pathHistory: [],
      availableNextNodes: [],
      start: vi.fn(),
      stop: vi.fn(),
      next: vi.fn(),
      prev: vi.fn(),
      goTo: vi.fn(),
      togglePlay: vi.fn(),
      selectBranch: vi.fn()
    },
    zoomToFit: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: false,
    canRedo: false,
    isSaving: false,
    colorThemeId: "classic",
    colorThemes: [],
    currentColorStyles: undefined,
    setColorTheme: vi.fn(),
    duplicateSelection: vi.fn(),
  })
}

function createPluginMock(settings: Record<string, unknown> = {}) {
  const canvasSettings = {
    showCanvasThumbnails: false,
    ...settings,
  }

  return {
    getCanvasSettings: vi.fn(() => canvasSettings),
    i18n: zhCN,
    updateCanvasSettings: vi.fn(async (nextSettings: Record<string, unknown>) => {
      Object.assign(canvasSettings, nextSettings)
      window.dispatchEvent(new CustomEvent("siyuan-canvas-settings-changed"))
    }),
  }
}

describe("CanvasWorkspace", () => {
  it("renders a stable canvas root for host theme attributes", () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='canvas-shell']").exists()).toBe(true)
  })

  it("replaces the top toolbar with a floating command palette trigger", () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='top-toolbar']").exists()).toBe(false)
    expect(wrapper.find(".canvas-toolbar").exists()).toBe(false)
    const trigger = wrapper.find("[data-testid='canvas-command-palette-trigger']")
    expect(trigger.exists()).toBe(true)
    expect(trigger.classes()).toContain("canvas-command-trigger")
    expect(trigger.attributes("data-tooltip")).toBe("命令面板 (Ctrl+K)")
    expect(trigger.attributes("aria-label")).toBe("命令面板 (Ctrl+K)")
    expect(trigger.attributes("title")).toBeUndefined()
  })

  it("renders the right command rail as four grouped button stacks", () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const rail = wrapper.find("[data-testid='canvas-command-bar']")
    expect(rail.exists()).toBe(true)
    expect(rail.classes()).toContain("canvas-command-bar")
    expect(rail.attributes("role")).toBe("toolbar")
    expect(rail.attributes("aria-orientation")).toBe("vertical")

    const groups = [
      ["canvas-command-group-primary", ["canvas-command-palette-trigger", "canvas-command-settings"]],
      ["canvas-command-group-viewport", ["canvas-command-zoom-in", "canvas-command-zoom-actual", "canvas-command-zoom-fit", "canvas-command-zoom-out"]],
      ["canvas-command-group-history", ["canvas-command-undo", "canvas-command-redo"]],
      ["canvas-command-group-help", ["canvas-command-help"]],
    ] as const
    expect(wrapper.findAll(".canvas-command-group")).toHaveLength(groups.length)
    for (const [groupId, buttonIds] of groups) {
      const group = wrapper.find(`[data-testid='${groupId}']`)
      expect(group.exists(), groupId).toBe(true)
      const buttons = group.findAll(".canvas-command-trigger")
      expect(buttons.map((button) => button.attributes("data-testid")), groupId).toEqual([...buttonIds])
      for (const button of buttons) {
        expect(button.attributes("type")).toBe("button")
        expect(button.attributes("aria-label")).toBeTruthy()
        expect(button.attributes("data-tooltip")).toBe(button.attributes("aria-label"))
      }
    }

    expect(wrapper.find("[data-testid='canvas-command-settings']").attributes("data-tooltip")).toBe("设置")
    expect(wrapper.find("[data-testid='canvas-command-zoom-in']").attributes("data-tooltip")).toBe("放大 (Shift++)")
    expect(wrapper.find("[data-testid='canvas-command-zoom-actual']").attributes("data-tooltip")).toBe("实际大小 (Shift+0)")
    expect(wrapper.find("[data-testid='canvas-command-zoom-fit']").attributes("data-tooltip")).toBe("适应内容 (F)")
    expect(wrapper.find("[data-testid='canvas-command-zoom-out']").attributes("data-tooltip")).toBe("缩小 (Shift+-)")
    expect(wrapper.find("[data-testid='canvas-command-undo']").attributes("data-tooltip")).toBe("撤销 (Ctrl+Z)")
    expect(wrapper.find("[data-testid='canvas-command-redo']").attributes("data-tooltip")).toBe("重做 (Ctrl+Y)")
    expect(wrapper.find("[data-testid='canvas-command-help']").attributes("data-tooltip")).toBe("帮助")
  })

  it("wires the right command rail buttons to editor actions", async () => {
    currentEditor = createEditorMock()
    currentEditor.canUndo = true
    currentEditor.canRedo = true
    vi.mocked(openHelpDialog).mockClear()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const actions: Array<[string, () => unknown]> = [
      ["canvas-command-settings", () => currentEditor.openSettings],
      ["canvas-command-zoom-in", () => currentEditor.zoomIn],
      ["canvas-command-zoom-actual", () => currentEditor.zoomToActualSize],
      ["canvas-command-zoom-fit", () => currentEditor.zoomToFit],
      ["canvas-command-zoom-out", () => currentEditor.zoomOut],
      ["canvas-command-undo", () => currentEditor.undo],
      ["canvas-command-redo", () => currentEditor.redo],
    ]
    for (const [testId, getAction] of actions) {
      const button = wrapper.find(`[data-testid='${testId}']`)
      expect(button.attributes("disabled"), testId).toBeUndefined()
      await button.trigger("click")
      expect(getAction(), testId).toHaveBeenCalledTimes(1)
    }

    await wrapper.find("[data-testid='canvas-command-help']").trigger("click")
    expect(openHelpDialog).toHaveBeenCalledTimes(1)
    expect(openHelpDialog).toHaveBeenCalledWith("帮助 — 快捷键与操作", expect.any(Array))
  })

  it("disables undo and redo when unavailable or the canvas is read-only", () => {
    currentEditor = createEditorMock()
    currentEditor.canUndo = false
    currentEditor.canRedo = false

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='canvas-command-undo']").attributes("disabled")).toBeDefined()
    expect(wrapper.find("[data-testid='canvas-command-redo']").attributes("disabled")).toBeDefined()

    currentEditor = createEditorMock()
    currentEditor.canUndo = true
    currentEditor.canRedo = true
    Object.assign(currentEditor, { readonly: true })
    const readOnlyWrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(readOnlyWrapper.find("[data-testid='canvas-command-undo']").attributes("disabled")).toBeDefined()
    expect(readOnlyWrapper.find("[data-testid='canvas-command-redo']").attributes("disabled")).toBeDefined()
  })

  it("renders visible alignment guides across the canvas world", () => {
    currentEditor = createEditorMock()
    currentEditor.alignmentGuides.visible = true
    currentEditor.alignmentGuides.guides = [
      { axis: "x", kind: "left", position: 120 },
      { axis: "y", kind: "top", position: 240 },
    ]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const verticalGuide = wrapper.find("[data-testid='alignment-guide-x']")
    const horizontalGuide = wrapper.find("[data-testid='alignment-guide-y']")

    expect(verticalGuide.exists()).toBe(true)
    expect(verticalGuide.attributes()).toMatchObject({
      x1: "2920",
      x2: "2920",
      y1: "0",
      y2: "4200",
    })
    expect(horizontalGuide.exists()).toBe(true)
    expect(horizontalGuide.attributes()).toMatchObject({
      x1: "0",
      x2: "5600",
      y1: "2340",
      y2: "2340",
    })
  })

  it("opens the command palette from the floating trigger", async () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='command-palette']").exists()).toBe(false)
    await wrapper.find("[data-testid='canvas-command-palette-trigger']").trigger("click")
    expect(wrapper.find("[data-testid='command-palette']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='command-palette']").text()).toContain("导出 PNG 图片")
    expect(wrapper.find("[data-testid='command-palette']").text()).toContain("帮助 — 快捷键与操作")
  })

  it("renders text cards with a drag-handle header above the body", () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const header = wrapper.find(".canvas-node--text .canvas-node__header")
    expect(header.exists()).toBe(true)
    expect(header.attributes("data-drag-handle")).toBe("true")
    expect(wrapper.find(".markdown-preview").exists()).toBe(true)
    // body 区被标记为可选中，drag 不能从这里发起
    expect(wrapper.find(".canvas-node--text .canvas-node__body--selectable").exists()).toBe(true)
  })

  it("renders text card header titles without markdown heading markers", () => {
    currentEditor = createEditorMock(createTextNode({
      text: "### 定义\n\n- 从有限的例子中找出规律",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find(".canvas-node--text .canvas-node__header-title").text()).toBe("定义")
  })

  it("renders Bilibili link cards with the desktop player and iframe permissions", () => {
    currentEditor = createEditorMock(createLinkNode({
      url: "https://www.bilibili.com/video/BV1ijLQ67EWd/?share_source=copy_web",
      height: 360,
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const iframe = wrapper.find(".canvas-node--link .link-card__iframe")
    expect(iframe.attributes("src")).toBe("https://player.bilibili.com/player.html?bvid=BV1ijLQ67EWd&p=1&autoplay=0&high_quality=1&danmaku=0&as_wide=1")
    expect(iframe.classes()).toContain("link-card__iframe--bilibili")
    expect(iframe.attributes("style")).toContain("width: 320px")
    expect(iframe.attributes("style")).toContain("height: 180px")
    expect(iframe.attributes("style")).toContain("transform: scaleY(1.8055555555555556)")
    expect(iframe.attributes("style")).toContain("transform-origin: left top")
    expect(iframe.attributes("allow")).toBe("autoplay; encrypted-media; fullscreen; picture-in-picture")
    expect(iframe.attributes("allowfullscreen")).toBeUndefined()
    expect(iframe.attributes("height")).toBe("100%")
  })

  it("remounts Bilibili link iframes when the card is resized", async () => {
    const node = createLinkNode({
      url: "https://www.bilibili.com/video/BV1ijLQ67EWd/?share_source=copy_web",
      width: 320,
      height: 180,
    })
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const firstIframe = wrapper.find(".canvas-node--link .link-card__iframe").element
    currentEditor.displayNodes[0].height = 420
    await nextTick()

    expect(wrapper.find(".canvas-node--link .link-card__iframe").element).not.toBe(firstIframe)
  })

  it("loads workspace storage images in text markdown through object URLs", async () => {
    const imagePath = "/data/storage/petal/siyuan-canvas/未命名.assets/1779613060426.png"
    const node = createTextNode({
      text: `![DSC05027.PNG](${imagePath})`,
    })
    currentEditor = createEditorMock(node)
    currentEditor.getRenderedMarkdown = vi.fn(() => `<p><img src="${imagePath}" alt="DSC05027.PNG"></p>`)
    const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue({
      blob: async () => new Blob(["png"], { type: "image/png" }),
      ok: true,
    } as Response)
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:canvas-image")
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})

    try {
      const wrapper = mount(CanvasWorkspace, {
        props: {
          bootstrap: {},
          plugin: {},
          setTitle: vi.fn(),
        },
      })

      await Promise.resolve()
      await Promise.resolve()
      await nextTick()
      await nextTick()

      expect(fetchSpy).toHaveBeenCalledWith("/api/file/getFile", expect.objectContaining({
        body: JSON.stringify({ path: imagePath }),
        method: "POST",
      }))
      expect(createObjectUrlSpy).toHaveBeenCalled()
      expect(wrapper.find(".canvas-node--text img").attributes("src")).toBe("blob:canvas-image")

      wrapper.unmount()
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:canvas-image")
    } finally {
      fetchSpy.mockRestore()
      createObjectUrlSpy.mockRestore()
      revokeObjectUrlSpy.mockRestore()
    }
  })

  it("renders linked SiYuan document file card header titles without path information", () => {
    const node = {
      id: "file-1",
      file: "/data/20260412094047-ihhbskn.sy",
      type: "file",
      x: 0,
      y: 0,
      width: 320,
      height: 180,
    }
    currentEditor = createEditorMock(node)
    currentEditor.getFileNodeDescription = vi.fn(() => "/Projects/Canvas/Spec")
    currentEditor.getNodeTitle = vi.fn(() => "Spec")
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      clampMode: "viewport",
      detail: "/Projects/Canvas/Spec",
      headline: "Spec",
      helper: "Opens in SiYuan",
      kind: "document",
      previewHtml: "<p>Preview</p>",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find(".canvas-node--file .canvas-node__header-title").text()).toBe("Spec")
  })

  it("lets a text card enter inline markdown editing and saves on blur", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".canvas-node").trigger("dblclick")

    const textarea = wrapper.find("textarea")
    expect(textarea.exists()).toBe(true)
    // 编辑态用整块 textarea，内容是节点完整 Markdown
    expect((textarea.element as HTMLTextAreaElement).value).toContain("### 定义")

    await textarea.setValue("## 已修改\n\n- 从有限的例子中找出规律")
    await textarea.trigger("blur")

    expect(currentEditor.updateTextNodeContent).toHaveBeenCalledWith(node.id, "## 已修改\n\n- 从有限的例子中找出规律")
    expect(wrapper.find("textarea").exists()).toBe(false)
  })

  it("supports Tab indent and Shift+Tab outdent while editing markdown", async () => {
    const node = createTextNode({ text: "- 甲\n- 乙" })
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".canvas-node").trigger("dblclick")
    const textarea = wrapper.find("textarea.canvas-node__editor")
    const element = textarea.element as HTMLTextAreaElement
    element.setSelectionRange(0, 0)

    const indentEvent = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
    element.dispatchEvent(indentEvent)
    await nextTick()
    expect(indentEvent.defaultPrevented).toBe(true)
    expect(element.value).toBe("    - 甲\n- 乙")
    expect(element.selectionStart).toBe(0)

    element.setSelectionRange(0, 0)
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }))
    await nextTick()
    expect(element.value).toBe("- 甲\n- 乙")
    wrapper.unmount()
  })

  it("converts a URL-only text card to a link when saving inline edits", async () => {
    const node = createTextNode({
      text: "https://example.com/old",
    })
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".canvas-node").trigger("dblclick")

    const textarea = wrapper.find("textarea")
    await textarea.setValue("https://example.com/new")
    await textarea.trigger("blur")

    expect(currentEditor.convertTextToLink).toHaveBeenCalledWith(node.id, "https://example.com/new")
    expect(currentEditor.updateTextNodeContent).not.toHaveBeenCalled()
  })

  it("converts a link card to text when saving inline edits without a URL", async () => {
    const node = createLinkNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".canvas-node").trigger("dblclick")

    const textarea = wrapper.find(".canvas-node__editor")
    await textarea.setValue("plain text")
    await textarea.trigger("blur")

    expect(currentEditor.convertLinkToText).toHaveBeenCalledWith(node.id, "plain text")
    expect(currentEditor.updateTextNodeContent).not.toHaveBeenCalled()
  })

  it("lets a group card enter label editing on double click and saves on blur", async () => {
    const node = createGroupNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".canvas-node").trigger("dblclick")

    const textarea = wrapper.find(".canvas-node__group-label-editor")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe(node.label)

    await textarea.setValue("更新后的分组标题")
    await textarea.trigger("blur")

    expect(currentEditor.updateTextNodeContent).toHaveBeenCalledWith(node.id, "更新后的分组标题")
  })

  it("renders edges with a color-matched arrow marker that stays attached to the line", () => {
    currentEditor = createEditorMock()
    currentEditor.state.document.edges = [
      {
        fromNode: "text-1",
        fromSide: "right",
        id: "edge-1",
        label: "",
        toNode: "text-2",
        toSide: "left",
      },
    ]
    currentEditor.getEdgePath = vi.fn(() => "M 0 0 L 100 0")

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const marker = wrapper.find("#canvas-edge-arrow")

    expect(marker.exists()).toBe(true)
    expect(marker.attributes("viewBox")).toBe("0 0 14 14")
    expect(marker.find("path").attributes("fill")).toBe("currentColor")
    expect(wrapper.find(".stage__edge").attributes("fill")).toBe("none")
    expect(wrapper.find(".stage__edge").attributes("stroke")).toBe("#6b7280")
    expect(wrapper.find(".stage__edge").attributes("marker-end")).toBe("url(#canvas-edge-arrow-end)")
    expect(wrapper.find(".stage__edges--interactive").attributes("data-canvas-png-export-ignore")).toBe("true")
  })

  it("provides a hoverable edge hit area above groups so the edge can be selected", async () => {
    const groupNode = createGroupNode()
    currentEditor = createEditorMock(groupNode)
    currentEditor.state.document.edges = [
      {
        fromNode: "text-1",
        fromSide: "right",
        id: "edge-1",
        label: "Group edge",
        toNode: "text-2",
        toSide: "left",
      },
    ]
    currentEditor.getEdgePath = vi.fn(() => "M 120 120 C 200 120, 280 120, 360 120")

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const hitArea = wrapper.find("[data-testid='edge-hit-area-edge-1']")
    expect(hitArea.exists()).toBe(true)

    await hitArea.trigger("mouseenter")
    expect(wrapper.find("[data-testid='edge-overlay-edge-1']").classes()).toContain("stage__edge--hovered")

    await hitArea.trigger("click")
    expect(currentEditor.selectEdge).toHaveBeenCalledWith("edge-1")

    await hitArea.trigger("mouseleave")
    expect(wrapper.find("[data-testid='edge-overlay-edge-1']").classes()).not.toContain("stage__edge--hovered")
  })

  it("renders segmented edge resize handles, one corner resize handle, and four enlarged connection anchors for each card", () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.findAll("[data-testid^='node-resize-']")).toHaveLength(9)
    expect(wrapper.find("[data-testid='node-resize-top-left']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-top-right']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-right-top']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-right-bottom']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-bottom-left']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-bottom-right']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-left-top']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='node-resize-left-bottom']").exists()).toBe(true)
    expect(wrapper.findAll("[data-testid^='node-anchor-']")).toHaveLength(4)
    expect(wrapper.find("[data-testid='node-resize-corner']").exists()).toBe(true)
  })

  it("wires edge handles and anchors to the side-aware editor actions", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='node-resize-top-left']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-resize-top-right']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-resize-left-top']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-resize-right-bottom']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-resize-corner']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-anchor-top']").trigger("pointerdown")
    await wrapper.find("[data-testid='node-anchor-bottom']").trigger("pointerdown")

    expect(currentEditor.startResize).toHaveBeenNthCalledWith(1, node, "top", expect.anything())
    expect(currentEditor.startResize).toHaveBeenNthCalledWith(2, node, "top", expect.anything())
    expect(currentEditor.startResize).toHaveBeenNthCalledWith(3, node, "left", expect.anything())
    expect(currentEditor.startResize).toHaveBeenNthCalledWith(4, node, "right", expect.anything())
    expect(currentEditor.startCornerResize).toHaveBeenCalledWith(node, expect.anything())
    expect(currentEditor.startConnectionDrag).toHaveBeenNthCalledWith(1, node, "top", expect.anything())
    expect(currentEditor.startConnectionDrag).toHaveBeenNthCalledWith(2, node, "bottom", expect.anything())
  })

  it("renders handles conditionally in large canvas scenarios (>20 nodes)", async () => {
    // 构造 25 个节点
    const nodes = Array.from({ length: 25 }, (_, i) => createTextNode({ id: `node-${i}` }))
    currentEditor = createEditorMock(nodes[0])
    currentEditor.state.document.nodes = nodes
    currentEditor.state.selectedNodeIds = [] // 均未选中

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    // 未选中且未 hover 时，不挂载任何把手 DOM
    expect(wrapper.findAll("[data-testid^='node-resize-']")).toHaveLength(0)

    // 选中第一个节点
    currentEditor.state.selectedNodeIds = [nodes[0].id]
    await nextTick()

    // 仅选中节点渲染 9 个尺寸把手与 4 个锚点
    expect(wrapper.findAll("[data-testid^='node-resize-']")).toHaveLength(9)
    expect(wrapper.findAll("[data-testid^='node-anchor-']")).toHaveLength(4)
  })

  it("renders node content conditionally with skeleton when outside viewport in large canvas scenarios (>20 nodes)", async () => {
    const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")
    const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight")
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 1000 })
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, value: 800 })

    try {
      // 构造 25 个节点，其中 1 个在视野内 (x: 100, y: 100)，其余远在视野外 (10000, 10000)
      const inViewNode = createTextNode({ id: "node-in-view", x: 100, y: 100, width: 300, height: 200, text: "可见卡片内容" })
      const outViewNodes = Array.from({ length: 24 }, (_, i) =>
        createTextNode({ id: `node-out-${i}`, x: 10000 + i * 500, y: 10000, width: 300, height: 200, text: `远离卡片 ${i}` })
      )
      const allNodes = [inViewNode, ...outViewNodes]

      currentEditor = createEditorMock(inViewNode)
      currentEditor.state.document.nodes = allNodes
      currentEditor.displayNodes = allNodes
      currentEditor.state.selectedNodeIds = []
      currentEditor.viewport = reactive({ scale: 1, x: 0, y: 0 })
      currentEditor.board = reactive({ height: 20000, left: 0, top: 0, width: 20000 })

      const wrapper = mount(CanvasWorkspace, {
        props: {
          bootstrap: {},
          plugin: {},
          setTitle: vi.fn(),
        },
      })
      await nextTick()

      // 视野内的节点完整渲染 Markdown 内容
      const inViewWrapper = wrapper.find('[data-canvas-node-id="node-in-view"]')
      expect(inViewWrapper.find(".canvas-node__content-skeleton").exists()).toBe(false)
      expect(inViewWrapper.text()).toContain("可见卡片内容")

      // 视野外的节点渲染轻量 skeleton 占位
      const outViewWrapper = wrapper.find('[data-canvas-node-id="node-out-0"]')
      expect(outViewWrapper.find(".canvas-node__content-skeleton").exists()).toBe(true)

      // 当视野外的节点被选中时，应该跳过裁剪完整渲染
      currentEditor.state.selectedNodeIds = ["node-out-0"]
      await nextTick()
      expect(outViewWrapper.find(".canvas-node__content-skeleton").exists()).toBe(false)
    } finally {
      if (origClientWidth) {
        Object.defineProperty(HTMLElement.prototype, "clientWidth", origClientWidth)
      }
      if (origClientHeight) {
        Object.defineProperty(HTMLElement.prototype, "clientHeight", origClientHeight)
      }
    }
  })

  it("does not render the top toolbar or its controls", () => {
    currentEditor = createEditorMock()
    currentEditor.state.filePath = "/data/storage/petal/siyuan-canvas/project.canvas"
    currentEditor.suggestedFilename = "project.canvas"

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='top-toolbar']").exists()).toBe(false)
    const retiredControls = [
      "top-toolbar-new",
      "top-toolbar-open",
      "top-toolbar-save",
      "top-toolbar-export",
      "top-toolbar-undo",
      "top-toolbar-redo",
      "top-toolbar-zoom-out",
      "top-toolbar-scale-value",
      "top-toolbar-zoom-in",
      "top-toolbar-reset-viewport",
      "top-toolbar-color-theme",
      "top-toolbar-command-palette",
      "top-toolbar-help",
      "top-toolbar-collapse",
    ]
    for (const testId of retiredControls) {
      expect(wrapper.find(`[data-testid='${testId}']`).exists(), testId).toBe(false)
    }
    expect(wrapper.find(".toolbar__meta").exists()).toBe(false)
    expect(wrapper.find(".canvas-toolbar-collapsed-bar").exists()).toBe(false)
    expect(wrapper.find("[data-testid='canvas-command-palette-trigger']").exists()).toBe(true)
  })

  it("opens the png export dialog from the command palette and confirms options", async () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='canvas-command-palette-trigger']").trigger("click")
    const pngItem = wrapper.findAll(".command-palette__item").find((item) => item.text().includes("导出 PNG 图片"))
    expect(pngItem).toBeTruthy()
    await pngItem!.trigger("click")

    expect(wrapper.find("[data-testid='png-export-dialog']").exists()).toBe(true)
    expect((wrapper.find("[data-testid='png-export-range-full']").element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.find("[data-testid='png-export-background-white']").element as HTMLInputElement).checked).toBe(true)

    await wrapper.find("[data-testid='png-export-range-viewport']").setValue(true)
    await wrapper.find("[data-testid='png-export-background-custom']").setValue(true)
    await wrapper.find("[data-testid='png-export-custom-color']").setValue("#123456")
    await wrapper.find("[data-testid='png-export-confirm']").trigger("click")

    expect(currentEditor.exportCanvasPng).toHaveBeenCalledWith({
      background: {
        color: "#123456",
        mode: "custom",
      },
      range: "viewport",
    })
    expect(wrapper.find("[data-testid='png-export-dialog']").exists()).toBe(false)
  })

  it("does not recursively reopen the custom png background color picker", async () => {
    currentEditor = createEditorMock()
    let colorInputProgrammaticClicks = 0
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
      if (this.type !== "color") return

      colorInputProgrammaticClicks += 1
      if (colorInputProgrammaticClicks > 1) {
        throw new Error("color input click recursed")
      }

      this.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    })

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='canvas-command-palette-trigger']").trigger("click")
    const pngItem = wrapper.findAll(".command-palette__item").find((item) => item.text().includes("导出 PNG 图片"))
    expect(pngItem).toBeTruthy()
    await pngItem!.trigger("click")
    await wrapper.find("[data-testid='png-export-background-custom']").trigger("click")
    await nextTick()
    await nextTick()

    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect((wrapper.find("[data-testid='png-export-background-custom']").element as HTMLInputElement).checked).toBe(true)
    clickSpy.mockRestore()
  })

  it("passes the new right-click canvas and document tree rename tips into the help dialog", async () => {
    currentEditor = createEditorMock()
    vi.mocked(openHelpDialog).mockClear()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='canvas-command-palette-trigger']").trigger("click")
    const helpItem = wrapper.findAll(".command-palette__item").find((item) => item.text().includes("帮助 — 快捷键与操作"))
    expect(helpItem).toBeTruthy()
    await helpItem!.trigger("click")

    expect(openHelpDialog).toHaveBeenCalledTimes(1)
    expect(openHelpDialog).toHaveBeenCalledWith(
      "帮助 — 快捷键与操作",
      expect.arrayContaining([
        {
          key: "鼠标右键拖拽画布空白区域",
          action: "平移画布",
        },
        {
          key: "拖拽节点",
          action: "移动节点位置",
        },
        {
          key: "拖拽节点锚点",
          action: "创建连线",
        },
      ]),
    )
  })

  it("does not render the retired zoom percentage control", () => {
    currentEditor = createEditorMock()
    currentEditor.viewport.scale = 1.37

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='top-toolbar-scale-value']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='top-toolbar-zoom-out']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='top-toolbar-zoom-in']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='top-toolbar-reset-viewport']").exists()).toBe(false)
  })

  it("only renders selection toolbar tooltips for buttons that declare one", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8").replace(/\r\n/g, "\n")

    expect(stylesheet).toContain(".selection-toolbar__menu-button[data-tooltip]::after")
    expect(stylesheet).toContain(".selection-toolbar__menu-button[data-tooltip]:hover::after")
    expect(stylesheet).not.toMatch(/\.selection-toolbar__menu-button::after\s*\{/)
  })

  it("renders the zoom percentage indicator and resets to actual size on click", async () => {
    currentEditor = createEditorMock()
    currentEditor.viewport.scale = 1.5

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const indicator = wrapper.find("[data-testid='zoom-indicator']")
    expect(indicator.exists()).toBe(true)
    expect(indicator.text()).toBe("150%")
    expect(indicator.attributes("title")).toBe("实际大小 (Shift+0)")

    currentEditor.viewport.scale = 0.8
    await indicator.trigger("click")

    expect(currentEditor.zoomToActualSize).toHaveBeenCalled()
  })

  it("wires stage interaction to canvas-surface activation and renders the bottom toolbar when active", async () => {
    currentEditor = createEditorMock()
    currentEditor.bottomToolbarVisible = true

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    await wrapper.find(".stage").trigger("pointerdown")

    expect(currentEditor.activateCanvasSurface).toHaveBeenCalled()
    expect(wrapper.find("[data-testid='bottom-toolbar']").exists()).toBe(true)
  })

  it("does not navigate the canvas when wheeling inside a scrollable selected node", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const body = wrapper.find(".canvas-node__body").element as HTMLElement
    // jsdom 不做布局，滚动指标需要手动打桩：可滚动且未到边界
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 400 })
    Object.defineProperty(body, "scrollTop", { configurable: true, value: 100 })

    body.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).not.toHaveBeenCalled()
  })

  it("does not navigate or zoom the canvas when wheeling at the top boundary of a scrollable node", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const body = wrapper.find(".canvas-node__body").element as HTMLElement
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 400 })
    Object.defineProperty(body, "scrollTop", { configurable: true, value: 0 })

    body.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: -120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).not.toHaveBeenCalled()
  })

  it("does not navigate or zoom the canvas when wheeling at the bottom boundary of a scrollable node", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const body = wrapper.find(".canvas-node__body").element as HTMLElement
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 400 })
    Object.defineProperty(body, "scrollTop", { configurable: true, value: 200 })

    body.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).not.toHaveBeenCalled()
  })

  it("allows canvas zoom when holding ctrl even inside a scrollable node", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const body = wrapper.find(".canvas-node__body").element as HTMLElement
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 400 })
    Object.defineProperty(body, "scrollTop", { configurable: true, value: 100 })

    body.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).toHaveBeenCalledTimes(1)
  })

  it("navigates the canvas when wheeling over a selected node that cannot scroll", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    // 选中卡片不能无条件吞掉滚轮，否则光标停在卡片上就滑不动画布
    wrapper.find(".canvas-node__body").element.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).toHaveBeenCalledTimes(1)
  })

  it("navigates the canvas horizontally when the node body can only scroll vertically", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const body = wrapper.find(".canvas-node__body").element as HTMLElement
    // 纵向可滚动、横向不可滚动；纯横向滑动应当交给画布而不是被整段吞掉
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 400 })
    Object.defineProperty(body, "scrollTop", { configurable: true, value: 100 })
    Object.defineProperty(body, "clientWidth", { configurable: true, value: 200 })
    Object.defineProperty(body, "scrollWidth", { configurable: true, value: 200 })

    body.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaX: 40,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).toHaveBeenCalledTimes(1)
  })

  it("keeps canvas navigation enabled when wheeling over an unselected node", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    wrapper.find(".canvas-node__body").element.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).toHaveBeenCalledTimes(1)
  })

  it("opens the file picker from the bottom toolbar file button", async () => {
    currentEditor = createEditorMock()
    currentEditor.bottomToolbarVisible = true

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='bottom-toolbar-file']").trigger("click")

    expect(currentEditor.openFilePickerDialog).toHaveBeenCalledTimes(1)
  })

  it("renders the file picker dialog and rich document preview card", () => {
    currentEditor = createEditorMock({
      id: "file-1",
      file: "/data/roadmap.sy",
      type: "file",
    })
    currentEditor.filePickerDialog.visible = true
    currentEditor.filePickerDialog.groups.documents = [{
      kind: "document",
      path: "/data/roadmap.sy",
      subtitle: "/Projects/Roadmap",
      title: "Roadmap",
    }]
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      clampMode: "viewport",
      detail: "/Projects/Roadmap",
      headline: "Roadmap",
      helper: "Opens in SiYuan",
      kind: "document",
      previewHtml: "<p>Preview</p>",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='file-picker-dialog']").exists()).toBe(true)
    expect(wrapper.find(".file-card__document-preview").html()).toContain("Preview")
  })

  it("renders all file picker result kinds in the dialog", () => {
    currentEditor = createEditorMock()
    currentEditor.filePickerDialog.visible = true
    currentEditor.filePickerDialog.groups.documents = [{
      kind: "document",
      path: "/data/roadmap.sy",
      subtitle: "/Projects/Roadmap",
      title: "Roadmap",
    }]
    currentEditor.filePickerDialog.groups.blocks = [{
      blockId: "20260412094047-block01",
      kind: "block",
      path: "20260412094047-block01",
      subtitle: "/Projects/Roadmap",
      title: "Road block",
    }]
    currentEditor.filePickerDialog.groups.canvases = [{
      kind: "canvas",
      path: "/data/storage/siyuan-canvas/road.canvas",
      subtitle: "/data/storage/siyuan-canvas/road.canvas",
      title: "road.canvas",
    }]
    currentEditor.filePickerDialog.groups.images = [{
      kind: "image",
      path: "assets/road.png",
      subtitle: "assets/road.png",
      title: "road.png",
    }]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='file-picker-option-document']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='file-picker-option-block']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='file-picker-option-canvas']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='file-picker-option-image']").exists()).toBe(true)
  })

  it("renders a block preview card without title or path and exposes the path as a tooltip", () => {
    currentEditor = createEditorMock({
      id: "file-block-1",
      file: "20260412094047-block01",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Block",
      clampMode: "viewport",
      detail: "/Projects/Roadmap",
      headline: "Road block",
      helper: "Opens block in SiYuan",
      kind: "block",
      previewHtml: "<ul><li>第一项</li></ul>",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const fileCard = wrapper.find(".file-card")

    expect(fileCard.attributes("title")).toBe("/Projects/Roadmap")
    expect(wrapper.find(".file-card__document-preview").html()).toContain("第一项")
    expect(fileCard.text()).not.toContain("Road block")
    expect(fileCard.text()).not.toContain("/Projects/Roadmap")
    expect(fileCard.text()).not.toContain("Opens block in SiYuan")
    expect(wrapper.find(".file-card__helper").exists()).toBe(false)
  })

  it("does not render a duplicate standalone image for block previews that already contain an image", () => {
    currentEditor = createEditorMock({
      id: "file-block-image-1",
      file: "20260412094047-imgroad",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Block",
      clampMode: "viewport",
      detail: "/Projects/Roadmap",
      headline: "Diagram",
      helper: "Opens block in SiYuan",
      imageSrc: "/data/assets/road.png",
      kind: "block",
      previewHtml: '<p><img src="/data/assets/road.png" alt="road"></p>',
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find(".file-card__image").exists()).toBe(false)
    expect(wrapper.findAll(".file-card__document-preview img")).toHaveLength(1)
  })

  it("renders a document preview card with the title and content while moving the path to a tooltip", () => {
    currentEditor = createEditorMock({
      id: "file-document-1",
      file: "/data/spec.sy",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      clampMode: "viewport",
      detail: "/Projects/Canvas/Spec",
      headline: "Spec",
      helper: "Opens in SiYuan",
      kind: "document",
      previewHtml: "<p>Document preview</p>",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const fileCard = wrapper.find(".file-card")

    expect(fileCard.attributes("title")).toBe("/Projects/Canvas/Spec")
    expect(fileCard.text()).toContain("Spec")
    expect(fileCard.text()).not.toContain("/Projects/Canvas/Spec")
    expect(fileCard.text()).not.toContain("Opens in SiYuan")
    expect(wrapper.find(".file-card__helper").exists()).toBe(false)
    expect(wrapper.find(".file-card__document-preview").html()).toContain("Document preview")
  })

  it("renders an image preview card without path, filename, or helper text", () => {
    currentEditor = createEditorMock({
      id: "file-image-1",
      file: "assets/road.png",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Image",
      detail: "assets/road.png",
      headline: "road.png",
      helper: "Image file",
      imageSrc: "/data/assets/road.png",
      kind: "image",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const fileCard = wrapper.find(".file-card")

    expect(wrapper.find(".file-card__image").exists()).toBe(true)
    expect(fileCard.text()).not.toContain("road.png")
    expect(fileCard.text()).not.toContain("assets/road.png")
    expect(fileCard.text()).not.toContain("Image file")
    expect(wrapper.find(".file-card__helper").exists()).toBe(false)
  })

  it("falls back to an alternate asset path when a document preview image fails to load", async () => {
    currentEditor = createEditorMock({
      id: "file-document-image-1",
      file: "/data/spec.sy",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      clampMode: "viewport",
      detail: "/Projects/Canvas/Spec",
      headline: "Spec",
      helper: "Opens in SiYuan",
      kind: "document",
      previewHtml: '<p><img src="/data/assets/road.png" alt="road"></p>',
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const image = wrapper.find(".file-card__document-preview img")

    expect(image.exists()).toBe(true)
    expect(image.attributes("src")).toBe("/data/assets/road.png")

    await image.trigger("error")

    expect(wrapper.find(".file-card__document-preview img").attributes("src")).toBe("/assets/road.png")
  })

  it("keeps mouse wheel events inside the file picker dialog instead of zooming the canvas", async () => {
    currentEditor = createEditorMock()
    currentEditor.filePickerDialog.visible = true
    currentEditor.filePickerDialog.groups.documents = [{
      kind: "document",
      path: "/data/roadmap.sy",
      subtitle: "/Projects/Roadmap",
      title: "Roadmap",
    }]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    wrapper.find("[data-testid='file-picker-dialog'] .canvas-dialog").element.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).not.toHaveBeenCalled()
  })

  it("hides the canvas minimap by default", () => {
    currentEditor = createEditorMock()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='canvas-minimap']").exists()).toBe(false)
  })

  it("renders inline search marks for group label decorations", () => {
    const node = createGroupNode({ label: "Alpha Beta Alpha" })
    currentEditor = createEditorMock(node)
    currentEditor.searchDecorations = [
      { current: false, start: 0, end: 5, targetId: "node:group-1:label" },
      { current: true, start: 11, end: 16, targetId: "node:group-1:label" },
    ]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const marks = wrapper.findAll(".canvas-search-mark")
    expect(marks.map(mark => mark.text())).toEqual(["Alpha", "Alpha"])
    expect(marks[1]?.classes()).toContain("canvas-search-mark--current")
  })

  it("renders inline search marks for multiple text node decorations in source order", () => {
    const node = createTextNode({ text: "Alpha Beta Alpha" })
    currentEditor = createEditorMock(node)
    currentEditor.searchDecorations = [
      { current: false, start: 0, end: 5, targetId: "node:text-1:text" },
      { current: true, start: 11, end: 16, targetId: "node:text-1:text" },
    ]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const marks = wrapper.findAll(".canvas-node--text .canvas-search-mark")
    expect(marks.map(mark => mark.text())).toEqual(["Alpha", "Alpha"])
    expect(marks[1]?.classes()).toContain("canvas-search-mark--current")
  })

  it("uses deep selectors for inline search marks injected with v-html", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8")

    expect(stylesheet).toContain(":is(.markdown-preview, .canvas-node__group-label) :deep(.canvas-search-mark) {")
    expect(stylesheet).toContain(":is(.markdown-preview, .canvas-node__group-label) :deep(.canvas-search-mark--current) {")
    expect(stylesheet).toContain("--canvas-search-highlight-color: var(--sfsr-highlight-color, var(--b3-theme-primary));")
    expect(stylesheet).toContain("background: color-mix(in srgb, var(--canvas-search-highlight-color) 22%, transparent);")
    expect(stylesheet).toContain("background: color-mix(in srgb, var(--canvas-search-highlight-color) 42%, transparent);")
    expect(stylesheet).not.toContain("color: var(--b3-theme-on-primary, #fff);")
    expect(stylesheet).toContain("color: inherit;")
    expect(stylesheet).toContain("text-decoration: underline;")
    expect(stylesheet).toContain("text-decoration-color: color-mix(in srgb, var(--canvas-search-highlight-color) 68%, black 32%);")
    expect(stylesheet).toContain("text-decoration-thickness: 3px;")
    expect(stylesheet).toContain("text-decoration-skip-ink: none;")
  })

  it("lets embedded video iframes fill resized text card height", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8")
    const cardRule = stylesheet.match(/:deep\(\.video-card\)\s*\{[^}]+\}/)?.[0] ?? ""
    const containerRule = stylesheet.match(/:deep\(\.video-card__iframe-container\)\s*\{[^}]+\}/)?.[0] ?? ""
    const iframeRule = stylesheet.match(/:deep\(\.video-card__iframe\)\s*\{[^}]+\}/)?.[0] ?? ""

    expect(cardRule).toContain("display: flex;")
    expect(cardRule).toContain("flex: 1;")
    expect(containerRule).toContain("flex: 1;")
    expect(containerRule).toContain("height: 100%;")
    expect(containerRule).not.toContain("aspect-ratio")
    expect(iframeRule).toContain("position: absolute;")
    expect(iframeRule).toContain("height: 100%;")
  })

  it("does not crop Bilibili markdown iframes injected with v-html", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8")
    const bilibiliRule = stylesheet.match(/:deep\(\.video-card--bilibili \.video-card__iframe\)\s*\{[^}]+\}/)?.[0] ?? ""

    expect(bilibiliRule).toContain("left: 0;")
    expect(bilibiliRule).toContain("top: 0;")
    expect(bilibiliRule).toContain("width: 100%;")
    expect(bilibiliRule).toContain("height: 100%;")
    expect(bilibiliRule).not.toContain("translate(-50%, -50%)")
  })

  it("renders the canvas minimap when enabled", () => {
    currentEditor = createEditorMock()
    currentEditor.getPluginSettings = vi.fn(() => ({
      showCanvasThumbnails: true,
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock({ showCanvasThumbnails: true }),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='canvas-minimap']").exists()).toBe(true)
  })

  it("bubbles wheel events over the minimap to the stage handler", async () => {
    currentEditor = createEditorMock()
    currentEditor.getPluginSettings = vi.fn(() => ({
      showCanvasThumbnails: true,
    }))

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: createPluginMock({ showCanvasThumbnails: true }),
        setTitle: vi.fn(),
      },
    })

    // 小地图渲染在 stage 内部且不拦截滚轮，在其上滑动等同于在画布上滑动
    wrapper.find("[data-testid='canvas-minimap']").element.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    }))
    await nextTick()

    expect(currentEditor.handleStageWheel).toHaveBeenCalledTimes(1)
  })

  it("updates canvas minimap visibility after settings change", async () => {
    const plugin = createPluginMock({ showCanvasThumbnails: true })
    currentEditor = createEditorMock()
    currentEditor.getPluginSettings = plugin.getCanvasSettings

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin,
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='canvas-minimap']").exists()).toBe(true)

    await plugin.updateCanvasSettings({ showCanvasThumbnails: false })
    await nextTick()

    expect(wrapper.find("[data-testid='canvas-minimap']").exists()).toBe(false)
  })

  it("falls back to an alternate asset path when an image file preview fails to load", async () => {
    currentEditor = createEditorMock({
      id: "file-image-1",
      file: "assets/road.png",
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Image",
      detail: "assets/road.png",
      headline: "road.png",
      helper: "Image file",
      imageSrc: "/data/assets/road.png",
      kind: "image",
    }))

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    const image = wrapper.find(".file-card__image")
    expect(image.exists()).toBe(true)
    expect(image.attributes("src")).toBe("/data/assets/road.png")

    await image.trigger("error")

    expect(wrapper.find(".file-card__image").attributes("src")).toBe("/assets/road.png")
  })

  it("loads workspace storage image file previews through object URLs", async () => {
    const source = "/data/storage/maps/roadmap.assets/dropped.png"
    currentEditor = createEditorMock({
      id: "file-workspace-image-1",
      file: source,
      type: "file",
    })
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Image",
      detail: source,
      headline: "dropped.png",
      helper: "Image file",
      imageSrc: source,
      kind: "image",
    }))
    const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue({
      blob: async () => new Blob(["png"], { type: "image/png" }),
      ok: true,
    } as Response)
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:canvas-file-image")
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})

    try {
      const wrapper = mount(CanvasWorkspace, {
        props: {
          bootstrap: {},
          plugin: createPluginMock(),
          setTitle: vi.fn(),
        },
      })

      await Promise.resolve()
      await Promise.resolve()
      await nextTick()
      await nextTick()

      expect(fetchSpy).toHaveBeenCalledWith("/api/file/getFile", expect.objectContaining({
        body: JSON.stringify({ path: source }),
        method: "POST",
      }))
      expect(createObjectUrlSpy).toHaveBeenCalled()
      expect(wrapper.find(".file-card__image").attributes("src")).toBe("blob:canvas-file-image")

      wrapper.unmount()
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:canvas-file-image")
    } finally {
      fetchSpy.mockRestore()
      createObjectUrlSpy.mockRestore()
      revokeObjectUrlSpy.mockRestore()
    }
  })

  it("allows the dock document area to scroll when the tree exceeds the viewport", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8").replace(/\r\n/g, "\n")
    const dockStylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/CanvasDock.vue"), "utf-8").replace(/\r\n/g, "\n")
    const rootStylesheet = readFileSync(resolve(__dirname, "../src/index.scss"), "utf-8").replace(/\r\n/g, "\n")
    const pluginTabsSource = readFileSync(resolve(__dirname, "../src/canvas/plugin-tabs.ts"), "utf-8").replace(/\r\n/g, "\n")

    expect(rootStylesheet).toContain(".siyuan-canvas__tab")
    expect(rootStylesheet).toContain("position: absolute;")
    expect(rootStylesheet).toContain("inset: 0;")
    expect(rootStylesheet).toContain("height: 100%;")
    expect(rootStylesheet).toContain("min-height: 0;")
    expect(rootStylesheet).toContain("overflow: hidden;")
    expect(pluginTabsSource).toContain("Object.assign(host.style")
    expect(pluginTabsSource).toContain("position: \"relative\"")
    expect(pluginTabsSource).toContain("height: \"100%\"")
    expect(pluginTabsSource).toContain("overflow: \"hidden\"")
    expect(stylesheet).toContain("grid-template-rows: auto minmax(0, 1fr);")
    expect(stylesheet).toContain("grid-template-columns: minmax(0, 1fr) minmax(0, 304px);")
    expect(stylesheet).toContain(".inspector {\n  overflow: hidden;\n  box-sizing: border-box;")
    expect(stylesheet).toContain("min-height: 0;")
    expect(stylesheet).not.toContain(".inspector__content")
    expect(dockStylesheet).toContain(".canvas-dock__body {")
    expect(dockStylesheet).toContain("flex: 1;")
    expect(dockStylesheet).toContain("overflow-y: auto;")
    expect(dockStylesheet).toContain("overscroll-behavior: contain;")
    expect(stylesheet).not.toContain("scrollbar-gutter: stable;")
  })

  it("uses one background color across the canvas shell, toolbar and stage", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8").replace(/\r\n/g, "\n")
    const shellBlock = stylesheet.slice(stylesheet.indexOf(".canvas-shell {"), stylesheet.indexOf(".canvas-command-trigger {"))
    const stageBlock = stylesheet.slice(stylesheet.indexOf(".stage {"), stylesheet.indexOf(".stage--readonly"))

    expect(shellBlock).toContain("background: var(--canvas-bg);")
    expect(shellBlock).toContain("grid-template-rows: minmax(0, 1fr);")
    expect(shellBlock).not.toContain("radial-gradient")
    expect(stylesheet).not.toContain("--canvas-toolbar-bg")
    expect(stageBlock).toContain("background-color: var(--canvas-bg);")
    expect(stageBlock).toContain("background-image: radial-gradient(circle, var(--canvas-grid) var(--canvas-grid-dot-size, 1px), transparent var(--canvas-grid-dot-size, 1px));")
    // 圆点画在格子中心，位置要整体左/上移半个格距，卡片边框才落在圆点上
    expect(stageBlock.replace(/\s+/g, " ")).toContain("background-position: calc(var(--canvas-grid-offset-x, 0px) - var(--canvas-grid-size, 22px) / 2) calc(var(--canvas-grid-offset-y, 0px) - var(--canvas-grid-size, 22px) / 2);")
    expect(stageBlock).toContain("background-size: var(--canvas-grid-size, 22px) var(--canvas-grid-size, 22px);")
    expect(stageBlock).not.toContain("linear-gradient")
  })

  it("isolates canvas overlays so native SiYuan dialogs stay above them", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8").replace(/\r\n/g, "\n")
    const shellBlock = stylesheet.slice(stylesheet.indexOf(".canvas-shell {"), stylesheet.indexOf(".canvas-shell[data-theme-mode"))

    expect(shellBlock).toContain("position: relative;")
    expect(shellBlock).toContain("isolation: isolate;")
    expect(shellBlock).toContain("z-index: 0;")
  })

  it("scales and translates the stage grid together with the canvas viewport", async () => {
    currentEditor = createEditorMock()
    currentEditor.viewport = reactive({ scale: 1, x: 0, y: 0 })

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    currentEditor.viewport.scale = 1.5
    currentEditor.viewport.x = 120
    currentEditor.viewport.y = -45
    await nextTick()

    const style = wrapper.find(".stage").attributes("style") || ""
    expect(style).toContain("--canvas-grid-size: 33px")
    expect(style).toContain("--canvas-grid-dot-size: 1.5px")
    expect(style).toContain("--canvas-grid-offset-x: 120px")
    expect(style).toContain("--canvas-grid-offset-y: -45px")
  })

  it("styles the bottom toolbar as a compact native-like floating bar", () => {
    const stylesheet = readFileSync(resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"), "utf-8").replace(/\r\n/g, "\n")
    const toolbarBlock = stylesheet.slice(stylesheet.indexOf(".bottom-toolbar {"), stylesheet.indexOf(".selection-toolbar--bottom"))

    expect(toolbarBlock).toContain("gap: 2px;")
    expect(toolbarBlock).toContain("padding: 4px;")
    expect(toolbarBlock).toContain("border-radius: 12px;")
    expect(toolbarBlock).toContain("width: 34px;")
    expect(toolbarBlock).toContain("height: 34px;")
    expect(toolbarBlock).toContain("background: transparent;")
    expect(toolbarBlock).not.toContain("transform: translateY(-1px);")
  })

  it("renders a single-selection floating toolbar with edit and no create-group action", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const toolbar = wrapper.find("[data-testid='selection-toolbar']")

    expect(toolbar.exists()).toBe(true)
    expect(toolbar.attributes("style")).toContain("left: 144px;")
    expect(toolbar.attributes("style")).toContain("top: 88px;")
    expect(wrapper.find("[data-testid='selection-toolbar-edit']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-toolbar-create-group']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-toolbar-more']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-toolbar-more']").attributes("data-tooltip")).toBe("更多")
    expect(wrapper.find("[data-testid='selection-toolbar-refresh']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-toolbar-delete']").attributes("data-tooltip")).toBe("删除")
    expect(wrapper.find("[data-testid='selection-toolbar-delete']").attributes("aria-label")).toBe("删除")
    expect(wrapper.find("[data-testid='selection-toolbar-delete'] .selection-toolbar__icon").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-toolbar-delete']").text()).toBe("")
    expect(wrapper.find("[data-testid='selection-toolbar-color']").attributes("data-tooltip")).toBe("颜色")
    expect(wrapper.find("[data-testid='selection-toolbar-center']").attributes("data-tooltip")).toBe("聚焦")
    expect(wrapper.find("[data-testid='selection-toolbar-edit']").attributes("data-tooltip")).toBe("编辑")

    await wrapper.find("[data-testid='selection-toolbar-color']").trigger("click")

    expect(currentEditor.toggleSelectionPopover).toHaveBeenCalledWith("color")
  })

  it("shows a refresh button for a single selected Siyuan document node and triggers refresh", async () => {
    const node = {
      id: "file-1",
      type: "file",
      file: "/data/roadmap.sy",
      x: 0,
      y: 0,
      width: 320,
      height: 180,
    }
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      detail: "/Projects/Roadmap",
      headline: "Roadmap",
      helper: "Opens in SiYuan",
      kind: "document",
    }))
    currentEditor.canRefreshSelectedSiyuanNode = true
    currentEditor.refreshSelectedSiyuanNode = vi.fn()
    currentEditor.selectionToolbarPopover = "more"

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='selection-toolbar-refresh']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-more-menu']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-more-refresh']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-more-refresh']").text()).toContain("刷新")
    expect(wrapper.find("[data-testid='selection-toolbar-ai-search']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-more-convert-to-text']").exists()).toBe(false)

    await wrapper.find("[data-testid='selection-more-refresh']").trigger("click")

    expect(currentEditor.refreshSelectedSiyuanNode).toHaveBeenCalled()
    expect(currentEditor.closeSelectionPopover).toHaveBeenCalled()
  })

  it("offers duplicate inside the more menu and closes it after running", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.selectionToolbarPopover = "more"
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const duplicate = wrapper.find("[data-testid='selection-more-duplicate']")
    expect(duplicate.exists()).toBe(true)
    expect(duplicate.text()).toContain("复制节点")
    expect(duplicate.find(".selection-toolbar__menu-icon").exists()).toBe(true)

    await duplicate.trigger("click")

    expect(currentEditor.duplicateSelection).toHaveBeenCalledTimes(1)
    expect(currentEditor.closeSelectionPopover).toHaveBeenCalled()
  })

  it("updates the floating toolbar theme class when the canvas theme mode changes", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const shell = wrapper.find("[data-testid='canvas-shell']").element as HTMLElement
    shell.setAttribute("data-theme-mode", "dark")
    await nextTick()
    await Promise.resolve()

    expect(wrapper.find("[data-testid='selection-toolbar']").classes()).toContain("selection-toolbar--dark")

    shell.setAttribute("data-theme-mode", "light")
    await nextTick()
    await Promise.resolve()

    expect(wrapper.find("[data-testid='selection-toolbar']").classes()).toContain("selection-toolbar--light")
  })

  it("renders a multi-selection floating toolbar with create-group and align menu", async () => {
    const firstNode = createTextNode()
    const secondNode = createTextNode({
      id: "text-2",
      text: "second node",
      x: 380,
    })
    currentEditor = createEditorMock(firstNode)
    currentEditor.displayNodes = [firstNode, secondNode]
    currentEditor.state.document.nodes = [firstNode, secondNode]
    currentEditor.selectedNode = firstNode
    currentEditor.selectedNodeCount = 2
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 220,
      y: 116,
    }
    currentEditor.selectionToolbarPopover = "layout"
    currentEditor.canConvertSelectionToText = true
    currentEditor.state.selectedNodeIds = [firstNode.id, secondNode.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='selection-toolbar-create-group']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-toolbar-more']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-toolbar-edit']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='selection-toolbar-align']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-toolbar-align']").attributes("data-tooltip")).toBe("对齐")
    expect(wrapper.find("[data-testid='selection-layout-menu']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-layout-action-left-align']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-layout-action-left-align']").attributes("data-tooltip")).toBe("Left align")
    expect(wrapper.find("[data-testid='selection-layout-action-left-align'] .selection-toolbar__menu-icon").exists()).toBe(true)
    expect(wrapper.find("[data-testid='selection-layout-action-left-align']").text()).toContain("Left align")

    await wrapper.find("[data-testid='selection-layout-action-left-align']").trigger("click")

    expect(currentEditor.applySelectionLayout).toHaveBeenCalledWith("left-align")
  })

  it("lets the floating toolbar edit button enter inline markdown editing", async () => {
    const node = createTextNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='selection-toolbar-edit']").trigger("click")

    const textarea = wrapper.find("textarea")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toContain("### 定义")

    await textarea.setValue("## Toolbar edit\n\n- 从有限的例子中找出规律")
    await textarea.trigger("blur")

    expect(currentEditor.updateTextNodeContent).toHaveBeenCalledWith(node.id, "## Toolbar edit\n\n- 从有限的例子中找出规律")
  })

  it("opens link URL editing from the floating toolbar edit action", async () => {
    const node = createLinkNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='selection-toolbar-edit']").trigger("click")

    const textarea = wrapper.find(".canvas-node__editor")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe(node.url)

    await textarea.setValue("https://updated.example.com")
    await textarea.trigger("blur")

    expect(currentEditor.updateTextNodeContent).toHaveBeenCalledWith(node.id, "https://updated.example.com")
  })

  it("opens group label editing from the floating toolbar edit action", async () => {
    const node = createGroupNode()
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    await wrapper.find("[data-testid='selection-toolbar-edit']").trigger("click")

    const textarea = wrapper.find(".canvas-node__group-label-editor")
    expect(textarea.exists()).toBe(true)
    expect((textarea.element as HTMLTextAreaElement).value).toBe(node.label)
    expect(currentEditor.activateNode).not.toHaveBeenCalled()
  })

  it("renders a visible card color from node.color using the shared selection color mapping", () => {
    const node = createTextNode({ color: "2" })
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const card = wrapper.find(".canvas-node").element as HTMLElement

    expect(card.style.borderColor).toBe("rgb(249, 115, 22)")
    expect(card.style.backgroundColor).toBe("rgba(249, 115, 22, 0.18)")
  })

  it("renders a visible group label badge outside the card using the shared selection color mapping", () => {
    const node = createGroupNode({ color: "1" })
    currentEditor = createEditorMock(node)

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const label = wrapper.find(".canvas-node__group-label").element as HTMLElement

    expect(label.style.backgroundColor).toBe("rgb(239, 68, 68)")
    expect(label.style.color).toBe("rgb(255, 255, 255)")
  })

  it("renders selection swatches with clear swatch on the third row and marks current color active", async () => {
    const node = createTextNode({ color: "1" })
    currentEditor = createEditorMock(node)
    currentEditor.selectionColors = ["1", "2", "3", "4", "5", "6"]
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.selectionToolbarPopover = "color"
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const swatches = wrapper.findAll(".selection-toolbar__swatch")

    expect(swatches).toHaveLength(9)
    expect(swatches[6]?.attributes("data-testid")).toBe("selection-color-clear")
    expect(wrapper.find("[data-testid='selection-color-clear']").classes()).not.toContain("selection-toolbar__swatch--active")
    expect(wrapper.find("[data-testid='selection-color-clear']").attributes("aria-label")).toBe("清除颜色")
    expect(wrapper.find("[data-testid='selection-color-clear']").attributes("aria-pressed")).toBe("false")
    expect(wrapper.find("[data-testid='selection-color-1']").classes()).toContain("selection-toolbar__swatch--active")
    expect(wrapper.find("[data-testid='selection-color-1']").attributes("aria-label")).toBe("颜色 1")
    expect(wrapper.find("[data-testid='selection-color-1']").attributes("aria-pressed")).toBe("true")

    await wrapper.find("[data-testid='selection-color-clear']").trigger("click")

    expect(currentEditor.applySelectionColor).toHaveBeenCalledWith("")
  })

  it("renders custom color swatches and applies custom colors on selection color palette", async () => {
    const node = createTextNode({ color: "1" })
    currentEditor = createEditorMock(node)
    currentEditor.selectionColors = ["1", "2", "3", "4", "5", "6"]
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.selectionToolbarPopover = "color"
    currentEditor.state.selectedNodeIds = [node.id]

    const wrapper = mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const customEmptyButton = wrapper.find("[data-testid='selection-color-custom-empty']")
    expect(customEmptyButton.exists()).toBe(true)
    expect(customEmptyButton.text()).toBe("+")

    const pickerButton = wrapper.find("[data-testid='selection-color-picker']")
    expect(pickerButton.exists()).toBe(true)

    const colorInput = wrapper.find("input[type='color']")
    expect(colorInput.exists()).toBe(true)

    await pickerButton.trigger("click")

    Object.defineProperty(colorInput.element, "value", {
      value: "#a123eb",
      writable: true,
    })

    await colorInput.trigger("change")

    expect(currentEditor.applySelectionColor).toHaveBeenCalledWith("#a123eb")

    wrapper.unmount()
  })

  it("shows the sprout button for a single selected Siyuan document node stored as a sy path", async () => {
    const node = {
      id: "file-1",
      type: "file",
      file: "/data/roadmap.sy",
      x: 0,
      y: 0,
      width: 320,
      height: 180,
    }
    currentEditor = createEditorMock(node)
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.state.selectedNodeIds = [node.id]
    currentEditor.getFileNodePreview = vi.fn(() => ({
      badge: "Document",
      detail: "/Projects/Roadmap",
      headline: "Roadmap",
      helper: "Opens in SiYuan",
      kind: "document",
    }))
    currentEditor.getResolvedFileNode = vi.fn(() => ({
      detail: "/Projects/Roadmap",
      document: {
        hpath: "/Projects/Roadmap",
        id: "20260412094047-ihhbskn",
        path: "/data/roadmap.sy",
        title: "Roadmap",
      },
      hpath: "/Projects/Roadmap",
      id: "20260412094047-ihhbskn",
      kind: "document",
      path: "/data/roadmap.sy",
      title: "Roadmap",
    }))
    currentEditor.loadSproutRelations = vi.fn()

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='selection-toolbar-sprout']").exists()).toBe(true)

    await wrapper.find("[data-testid='selection-toolbar-sprout']").trigger("click")

    expect(currentEditor.loadSproutRelations).toHaveBeenCalledWith("20260412094047-ihhbskn")
  })

  it("closes the open selection popover when clicking outside the toolbar", async () => {
    currentEditor = createEditorMock()
    currentEditor.selectionToolbar = {
      placement: "top",
      visible: true,
      x: 144,
      y: 88,
    }
    currentEditor.selectionToolbarPopover = "color"
    currentEditor.state.selectedNodeIds = ["text-1"]

    mount(CanvasWorkspace, {
      attachTo: document.body,
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))

    expect(currentEditor.closeSelectionPopover).toHaveBeenCalledTimes(1)
  })

  it("renders a floating edge toolbar with an icon-triggered direction dropdown", async () => {
    currentEditor = createEditorMock()
    currentEditor.state.document.edges = [{
      color: "2",
      endArrow: true,
      fromNode: "text-1",
      fromSide: "bottom",
      id: "edge-1",
      label: "flow",
      startArrow: false,
      toNode: "text-2",
      toSide: "top",
    }]
    currentEditor.state.selectedEdgeId = "edge-1"
    currentEditor.selectedEdge = currentEditor.state.document.edges[0]
    currentEditor.edgeToolbar = {
      placement: "top",
      visible: true,
      x: 200,
      y: 120,
    }
    currentEditor.edgeToolbarPopover = "direction"

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='edge-toolbar']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-delete']").attributes("aria-label")).toBe("删除")
    expect(wrapper.find("[data-testid='edge-toolbar-delete']").attributes("data-tooltip")).toBe("删除")
    expect(wrapper.find("[data-testid='edge-toolbar-color']").attributes("aria-label")).toBe("颜色")
    expect(wrapper.find("[data-testid='edge-toolbar-color']").attributes("data-tooltip")).toBe("颜色")
    expect(wrapper.find("[data-testid='edge-toolbar-center']").attributes("aria-label")).toBe("聚焦")
    expect(wrapper.find("[data-testid='edge-toolbar-center']").attributes("data-tooltip")).toBe("聚焦")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-trigger']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-direction-trigger']").attributes("aria-label")).toBe("箭头方向")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-trigger']").attributes("data-tooltip")).toBe("箭头方向")
    expect(wrapper.find("[data-testid='edge-direction-menu']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-edit-label']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-edit-label']").attributes("aria-label")).toBe("备注标签")
    expect(wrapper.find("[data-testid='edge-toolbar-edit-label']").attributes("data-tooltip")).toBe("备注标签")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-none'] .selection-toolbar__menu-icon").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-direction-single'] .selection-toolbar__menu-icon").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-direction-both'] .selection-toolbar__menu-icon").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-toolbar-direction-none']").text()).toContain("无方向")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-single']").text()).toContain("单向")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-both']").text()).toContain("双向")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-single']").classes()).toContain("selection-toolbar__menu-button--active")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-none']").classes()).not.toContain("selection-toolbar__menu-button--active")

    await wrapper.find("[data-testid='edge-toolbar-direction-trigger']").trigger("click")
    expect(currentEditor.toggleEdgePopover).toHaveBeenCalledWith("direction")

    await wrapper.find("[data-testid='edge-toolbar-direction-both']").trigger("click")

    expect(currentEditor.updateSelectedEdgeDirection).toHaveBeenCalledWith("both")
  })

  it("highlights the current edge direction in the dropdown for a legacy single-direction edge", () => {
    currentEditor = createEditorMock()
    currentEditor.state.document.edges = [{
      fromNode: "text-1",
      fromSide: "right",
      id: "edge-1",
      toNode: "text-2",
      toSide: "left",
    }]
    currentEditor.state.selectedEdgeId = "edge-1"
    currentEditor.selectedEdge = currentEditor.state.document.edges[0]
    currentEditor.selectedEdgeDirectionMode = "single"
    currentEditor.edgeToolbar = {
      placement: "top",
      visible: true,
      x: 200,
      y: 120,
    }
    currentEditor.edgeToolbarPopover = "direction"

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='edge-toolbar-direction-single']").classes()).toContain("selection-toolbar__menu-button--active")
    expect(wrapper.find("[data-testid='edge-toolbar-direction-none']").classes()).not.toContain("selection-toolbar__menu-button--active")
  })

  it("renders selected edge endpoint handles and wires them to edge endpoint dragging", async () => {
    currentEditor = createEditorMock()
    currentEditor.state.document.edges = [{
      fromNode: "text-1",
      fromSide: "right",
      id: "edge-1",
      toNode: "text-2",
      toSide: "left",
    }]
    currentEditor.state.selectedEdgeId = "edge-1"
    currentEditor.selectedEdge = currentEditor.state.document.edges[0]
    currentEditor.selectedEdgeHandlePositions = {
      from: { x: 280, y: 140 },
      to: { x: 420, y: 180 },
    }

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='edge-endpoint-from']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-endpoint-to']").exists()).toBe(true)

    await wrapper.find("[data-testid='edge-endpoint-to']").trigger("pointerdown")

    expect(currentEditor.startEdgeEndpointDrag).toHaveBeenCalledWith("to", expect.anything())
  })

  it("renders dual edge markers and persists inline edge label edits on input", async () => {
    currentEditor = createEditorMock()
    currentEditor.state.document.edges = [{
      color: "4",
      endArrow: true,
      fromNode: "text-1",
      fromSide: "bottom",
      id: "edge-1",
      label: "old",
      startArrow: true,
      toNode: "text-2",
      toSide: "top",
    }]
    currentEditor.state.selectedEdgeId = "edge-1"
    currentEditor.selectedEdge = currentEditor.state.document.edges[0]
    currentEditor.edgeLabelDraft = "old"
    currentEditor.editingEdgeLabelId = "edge-1"
    currentEditor.edgeLabelEditorPosition = { x: 320, y: 180 }
    currentEditor.getEdgeLabelPosition = vi.fn(() => ({ x: 320, y: 180 }))
    currentEditor.getEdgePath = vi.fn(() => "M 100 100 C 140 140, 280 220, 320 260")

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find(".stage__edge").attributes("marker-start")).toBe("url(#canvas-edge-arrow-start)")
    expect(wrapper.find(".stage__edge").attributes("marker-end")).toBe("url(#canvas-edge-arrow-end)")
    expect(wrapper.find(".stage__edge").attributes("fill")).toBe("none")
    expect(wrapper.find(".stage__edge").attributes("stroke")).toBe("#6b7280")
    expect(wrapper.find("[data-testid='edge-label-editor']").exists()).toBe(true)

    await wrapper.find("[data-testid='edge-label-editor']").setValue("updated")

    expect(currentEditor.updateEditingEdgeLabel).toHaveBeenCalledWith("updated")

    await wrapper.find("[data-testid='edge-label-editor']").trigger("blur")

    expect(currentEditor.submitEdgeLabelEditing).toHaveBeenCalledTimes(1)
  })

  it("renders a reconnect preview line while dragging an edge endpoint", () => {
    currentEditor = createEditorMock()
    currentEditor.edgeReconnectDraft = {
      edgeId: "edge-1",
      endpoint: "to",
      targetNodeId: "",
      targetSide: "",
      toX: 340,
      toY: 280,
      visible: true,
    }
    currentEditor.getEdgeReconnectDraftPath = vi.fn(() => "M 280 140 C 320 140, 340 280, 340 280")

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find("[data-testid='edge-reconnect-draft']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='edge-reconnect-draft']").attributes("d")).toContain("340 280")
  })

  it("selects highlighted branch nodes through presentation branch selection", async () => {
    const currentNode = createTextNode({ id: "node-a", text: "A", x: 0 })
    const branchNode = createTextNode({ id: "node-b", text: "B", x: 400 })
    currentEditor = createEditorMock(currentNode)
    currentEditor.displayNodes = [currentNode, branchNode]
    currentEditor.state.document.nodes = [currentNode, branchNode]
    currentEditor.presentation.isActive = true
    currentEditor.presentation.currentNodeId = "node-a"
    currentEditor.presentation.availableNextNodes = ["node-b"]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock(),
        setTitle: vi.fn(),
      },
    })

    await wrapper.find('[data-canvas-node-id="node-b"]').trigger("click")

    expect(currentEditor.presentation.selectBranch).toHaveBeenCalledWith("node-b")
    expect(currentEditor.presentation.goTo).not.toHaveBeenCalled()
  })

  it("highlights the actual current node in mask presentation mode", () => {
    const previousNode = createTextNode({ id: "node-a", text: "A", x: 0 })
    const currentNode = createTextNode({ id: "node-b", text: "B", x: 400 })
    currentEditor = createEditorMock(previousNode)
    currentEditor.displayNodes = [previousNode, currentNode]
    currentEditor.state.document.nodes = [previousNode, currentNode]
    currentEditor.state.selectedNodeIds = ["node-b"]
    currentEditor.selectedNode = currentNode
    currentEditor.presentation.isActive = true
    currentEditor.presentation.currentNodeId = "node-b"
    currentEditor.presentation.pathHistory = ["node-a"]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock({ presentationStyle: "mask" }),
        setTitle: vi.fn(),
      },
    })

    const nodeA = wrapper.find('[data-canvas-node-id="node-a"]')
    const nodeB = wrapper.find('[data-canvas-node-id="node-b"]')

    expect(nodeA.classes()).toContain("canvas-node--presentation-history")
    expect(nodeA.classes()).not.toContain("canvas-node--presentation-current")
    expect(nodeB.classes()).toContain("canvas-node--presentation-current")
  })

  it("keeps the last edge in the travelled path highlighted in mask presentation mode", () => {
    const nodeA = createTextNode({ id: "node-a", text: "A", x: 0 })
    const nodeB = createTextNode({ id: "node-b", text: "B", x: 400 })
    const nodeC = createTextNode({ id: "node-c", text: "C", x: 800 })
    currentEditor = createEditorMock(nodeA)
    currentEditor.displayNodes = [nodeA, nodeB, nodeC]
    currentEditor.state.document.nodes = [nodeA, nodeB, nodeC]
    currentEditor.state.document.edges = [
      { id: "edge-ab", fromNode: "node-a", fromSide: "right", toNode: "node-b", toSide: "left" },
      { id: "edge-bc", fromNode: "node-b", fromSide: "right", toNode: "node-c", toSide: "left" },
    ]
    currentEditor.getEdgePath = vi.fn(() => "M 0 0 L 100 0")
    currentEditor.presentation.isActive = true
    currentEditor.presentation.currentNodeId = "node-c"
    currentEditor.presentation.pathHistory = ["node-a", "node-b"]

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: createPluginMock({ presentationStyle: "mask" }),
        setTitle: vi.fn(),
      },
    })

    expect(wrapper.find('[data-testid="edge-overlay-edge-ab"]').classes()).toContain("stage__edge--presentation-path")
    expect(wrapper.find('[data-testid="edge-overlay-edge-bc"]').classes()).toContain("stage__edge--presentation-path")
  })

  it("does not mark editor dirty before inline markdown commit and protects query SQL from stage blur overwrite", async () => {
    const textNode = createTextNode({ id: "text-1", text: "initial" })
    const queryNode = {
      id: "query-1",
      type: "query",
      sql: "SELECT * FROM blocks LIMIT 5",
      refreshInterval: 0,
      maxResults: 5,
      x: 400,
      y: 100,
      width: 300,
      height: 220,
    } as any
    currentEditor = createEditorMock(textNode)
    currentEditor.displayNodes = [textNode, queryNode]
    currentEditor.state.document.nodes = [textNode, queryNode]
    currentEditor.state.isDirty = false

    const wrapper = mount(CanvasWorkspace, {
      props: {
        bootstrap: {},
        plugin: {},
        setTitle: vi.fn(),
      },
    })

    const nodes = wrapper.findAll(".canvas-node")
    await nodes[0].trigger("dblclick")
    const textarea = wrapper.find("textarea")
    await textarea.setValue("typing without blur")
    expect(currentEditor.state.isDirty).toBe(false)
    await textarea.trigger("blur")
    expect(currentEditor.updateTextNodeContent).toHaveBeenCalledWith(textNode.id, "typing without blur")

    await nodes[1].trigger("dblclick")
    const sqlInput = wrapper.find(".query-editor__textarea")
    expect(sqlInput.exists()).toBe(true)
    expect((sqlInput.element as HTMLTextAreaElement).value).toBe("SELECT * FROM blocks LIMIT 5")

    await wrapper.find("section.stage").trigger("pointerdown")
    expect(currentEditor.updateNodeField).not.toHaveBeenCalledWith("query-1", "sql", "")
  })

  it("revokes cached image object URLs when switching canvas filePath", async () => {
    const imagePath = "/data/storage/petal/siyuan-canvas/assets/demo.png"
    const node = createTextNode({ text: `![demo](${imagePath})` })
    currentEditor = createEditorMock(node)
    currentEditor.filePath = "/data/canvas-one.canvas"
    currentEditor.getRenderedMarkdown = vi.fn(() => `<p><img src="${imagePath}" alt="demo"></p>`)
    const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue({
      blob: async () => new Blob(["png"], { type: "image/png" }),
      ok: true,
    } as Response)
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:switch-image")
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})

    try {
      const wrapper = mount(CanvasWorkspace, {
        props: {
          bootstrap: {},
          plugin: {},
          setTitle: vi.fn(),
        },
      })

      await Promise.resolve()
      await Promise.resolve()
      await nextTick()
      await nextTick()

      expect(createObjectUrlSpy).toHaveBeenCalled()

      currentEditor.filePath = "/data/canvas-two.canvas"
      await nextTick()

      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:switch-image")
      wrapper.unmount()
    } finally {
      fetchSpy.mockRestore()
      createObjectUrlSpy.mockRestore()
      revokeObjectUrlSpy.mockRestore()
    }
  })

  it("keeps edge resize handles clickable at 50px node size and preserves downward inspector tooltips", () => {
    const stylesheet = readFileSync(
      resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"),
      "utf-8",
    ).replace(/\r\n/g, "\n")

    expect(stylesheet).toContain("--canvas-node-midpoint-shield: 28px;")
    expect(stylesheet).toContain("--canvas-node-resize-corner-inset: clamp(4px, 10%, 14px);")
    expect(stylesheet).toContain("calc(50% - var(--canvas-node-midpoint-shield) / 2 - var(--canvas-node-resize-corner-inset))")
    expect(stylesheet).toContain(".canvas-node__body {\n  flex: 1;\n  /* 上下 10px 内边距 + 上下 1px 边框 = 22px，正好等于一个网格单位 */\n  padding: 10px 14px;")
    expect(stylesheet).toContain(".inspector [data-tooltip]::after {\n  top: calc(100% + 8px);")
    expect(stylesheet).toContain(".canvas-command-trigger[data-tooltip]::after {")
    expect(stylesheet).not.toContain(".canvas-toolbar")
  })

  it("styles the right command rail as grouped vertical stacks with left-side tooltips", () => {
    const stylesheet = readFileSync(
      resolve(__dirname, "../src/components/canvas/canvas-workspace.scss"),
      "utf-8",
    ).replace(/\r\n/g, "\n")

    expect(stylesheet).toContain(".canvas-command-bar {\n  position: absolute;\n  top: 12px;\n  right: 12px;\n  z-index: 30;\n  display: flex;\n  flex-direction: column;")
    expect(stylesheet).toContain(".canvas-command-group {\n  display: flex;\n  flex-direction: column;\n  border: 1px solid var(--canvas-border);\n  border-radius: 10px;")
    expect(stylesheet).toContain(".canvas-command-trigger + .canvas-command-trigger::before {")
    expect(stylesheet).toContain(".canvas-command-trigger[data-tooltip]::after {\n  content: attr(data-tooltip);\n  position: absolute;\n  top: 50%;\n  right: calc(100% + 8px);")
    expect(stylesheet).toContain("transform: translate(0, -50%);")
    expect(stylesheet).not.toContain(".canvas-command-trigger {\n  position: absolute;")
  })

})
