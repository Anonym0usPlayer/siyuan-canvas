/* @vitest-environment jsdom */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { mount } from "@vue/test-utils"
import {
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { ref } from "vue"
import CanvasDock from "@/components/canvas/CanvasDock.vue"
import type { WorkspaceTreeNode } from "@/canvas/use-canvas-editor-workspace-tree"
import zhCN from "@/i18n/zh_CN.json"

const DOC_PATH = "/data/storage/petal/siyuan-canvas/hello.canvas"

function createWorkspaceTreeMock(overrides: Record<string, unknown> = {}) {
  const workspaceDocuments = ref<WorkspaceTreeNode[]>([
    {
      type: "folder",
      name: "projects",
      path: "/data/storage/petal/siyuan-canvas/projects",
      children: [],
    },
    {
      type: "file",
      name: "hello.canvas",
      path: DOC_PATH,
    },
  ])
  return {
    workspaceDocuments,
    expandedFolders: ref(new Set<string>()),
    workspaceSortField: ref("name"),
    workspaceSortDirection: ref("asc"),
    allFoldersExpanded: ref(false),
    refreshWorkspaceDocuments: vi.fn(),
    toggleFolderExpand: vi.fn(),
    deleteWorkspaceDocument: vi.fn(),
    renameWorkspaceDocument: vi.fn(),
    copyWorkspaceDocument: vi.fn(),
    deleteWorkspaceFolder: vi.fn(),
    createWorkspaceCanvas: vi.fn(),
    createWorkspaceFolder: vi.fn(),
    collapseAllFolders: vi.fn(),
    expandAllFolders: vi.fn(),
    setWorkspaceSortField: vi.fn(),
    setWorkspaceSortDirection: vi.fn(),
    openInExplorer: vi.fn(),
    moveWorkspaceFile: vi.fn(),
    ...overrides,
  }
}

function createPluginMock(overrides: Record<string, unknown> = {}) {
  const activeEditor = ref<any>(null)
  const workspaceTree = createWorkspaceTreeMock()
  const plugin = {
    activeEditor,
    workspaceTree,
    getCanvasSettings: vi.fn(() => ({
      defaultCanvasDirectory: "/data/storage/petal/siyuan-canvas",
      colorTheme: "classic",
    })),
    getOrCreateWorkspaceTree: vi.fn(() => workspaceTree),
    getRecentCanvasFiles: vi.fn(() => [
      { path: "/data/storage/petal/siyuan-canvas/recent.canvas", title: "recent.canvas" },
    ]),
    removeRecentCanvasFile: vi.fn(),
    openCanvasTab: vi.fn(),
    i18n: zhCN,
    ...overrides,
  }
  return { plugin, workspaceTree, activeEditor }
}

describe("CanvasDock", () => {
  it("renders a KMind-style header with the document tree only", async () => {
    const { plugin } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    // 不再包含页签导航、选区面板、分区卡片与最近打开
    expect(wrapper.find("[data-testid='inspector-tabs']").exists()).toBe(false)
    expect(wrapper.find(".inspector__tab").exists()).toBe(false)
    expect(wrapper.find(".inspector__section").exists()).toBe(false)
    expect(wrapper.find(".recent-list").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("最近打开")
    expect(plugin.getRecentCanvasFiles).not.toHaveBeenCalled()

    // 顶部标题栏与操作按钮（新建画布、新建文件夹、排序、展开/折叠、刷新）
    const header = wrapper.find(".canvas-dock__header")
    expect(header.exists()).toBe(true)
    expect(header.classes()).toContain("block__icons")
    expect(header.find(".block__logo").text()).toBe("Canvas")
    const buttons = header.findAll(".block__icon")
    expect(buttons).toHaveLength(5)
    expect(buttons.map(button => button.attributes("aria-label"))).toEqual([
      "新建画布",
      "新建文件夹",
      "排序",
      "全部展开",
      "刷新",
    ])
    expect(header.find(".canvas-dock__actions").exists()).toBe(true)
    for (const button of buttons) {
      const svg = button.find("svg")
      expect(svg.exists()).toBe(true)
      expect(svg.attributes("viewBox")).not.toBe("0 0 48 48")
      expect(svg.attributes("stroke-width")).toBe("1.7")
    }

    // 文档树使用思源原生列表类
    expect(wrapper.find(".workspace-tree").exists()).toBe(true)
    expect(wrapper.find(".workspace-tree__folder-header").classes()).toContain("b3-list-item")
    expect(wrapper.find(".workspace-tree__file").classes()).toContain("b3-list-item")
    expect(wrapper.find(".workspace-tree__file-open").classes()).toContain("b3-list-item__text")
    expect(wrapper.text()).toContain("hello.canvas")

    wrapper.unmount()
  })

  it("switches the expand-all button to a collapse icon when every folder is expanded", async () => {
    const { plugin, workspaceTree } = createPluginMock()
    workspaceTree.allFoldersExpanded.value = true
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    const collapseButton = wrapper.find(".block__icon[aria-label='全部折叠']")
    expect(collapseButton.exists()).toBe(true)
    expect(collapseButton.find("svg").html()).toContain("m15 5 3 3 3-3")

    workspaceTree.allFoldersExpanded.value = false
    await wrapper.vm.$nextTick()
    const expandButton = wrapper.find(".block__icon[aria-label='全部展开']")
    expect(expandButton.exists()).toBe(true)
    expect(expandButton.find("svg").html()).toContain("m15 8 3-3 3 3")

    wrapper.unmount()
  })

  it("keeps showing documents when an editor becomes active", async () => {
    const { plugin, activeEditor } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    activeEditor.value = {
      state: {
        filePath: DOC_PATH,
        selectedNodeIds: ["node-1"],
        selectedEdgeId: "",
        document: { nodes: [], edges: new Map() },
      },
      selectedNodeCount: 1,
      selectedEdge: null,
    }
    await wrapper.vm.$nextTick()

    expect(wrapper.find(".workspace-tree__file--active").exists()).toBe(true)
    expect(wrapper.text()).toContain("hello.canvas")

    activeEditor.value = null
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain("hello.canvas")
    expect(wrapper.find(".workspace-tree__file--active").exists()).toBe(false)

    wrapper.unmount()
  })

  it("opens documents and triggers row actions from the tree", async () => {
    const { plugin, workspaceTree } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    await wrapper.find(".workspace-tree__file-open").trigger("click")
    expect(plugin.openCanvasTab).toHaveBeenCalledWith({ path: DOC_PATH })

    const actions = wrapper.findAll(".workspace-tree__file-action")
    expect(actions).toHaveLength(2)
    expect(actions[0].attributes("aria-label")).toBe("重命名")
    expect(actions[1].attributes("aria-label")).toBe("复制")

    await actions[0].trigger("click")
    expect(workspaceTree.renameWorkspaceDocument).toHaveBeenCalledWith(DOC_PATH)
    await actions[1].trigger("click")
    expect(workspaceTree.copyWorkspaceDocument).toHaveBeenCalledWith(DOC_PATH)
    await wrapper.find(".workspace-tree__file-delete").trigger("click")
    expect(workspaceTree.deleteWorkspaceDocument).toHaveBeenCalledWith(DOC_PATH)

    wrapper.unmount()
  })

  it("creates documents and folders, toggles folders and refreshes from the header", async () => {
    const { plugin, workspaceTree } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()
    expect(workspaceTree.refreshWorkspaceDocuments).toHaveBeenCalledTimes(1)

    await wrapper.find(".block__icon[aria-label='新建画布']").trigger("click")
    expect(workspaceTree.createWorkspaceCanvas).toHaveBeenCalledWith(undefined)
    await wrapper.find(".block__icon[aria-label='新建文件夹']").trigger("click")
    expect(workspaceTree.createWorkspaceFolder).toHaveBeenCalledTimes(1)
    await wrapper.find(".block__icon[aria-label='全部展开']").trigger("click")
    expect(workspaceTree.expandAllFolders).toHaveBeenCalledTimes(1)
    await wrapper.find(".block__icon[aria-label='刷新']").trigger("click")
    expect(workspaceTree.refreshWorkspaceDocuments).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it("sorts from the header dropdown and closes it after choosing", async () => {
    const { plugin, workspaceTree } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    const sortBtn = wrapper.find(".block__icon[aria-label='排序']")
    expect(sortBtn.exists()).toBe(true)
    await sortBtn.trigger("click")
    await wrapper.vm.$nextTick()

    const sortDropdown = wrapper.find(".canvas-dock__sort-menu")
    expect(sortDropdown.exists()).toBe(true)

    const byUpdated = sortDropdown.findAll(".canvas-dock__sort-item").find(item => item.text() === "按编辑时间")
    await byUpdated?.trigger("click")
    expect(workspaceTree.setWorkspaceSortField).toHaveBeenCalledWith("updated")
    expect(wrapper.find(".canvas-dock__sort-menu").exists()).toBe(false)

    await sortBtn.trigger("click")
    const desc = wrapper.findAll(".canvas-dock__sort-item").find(item => item.text() === "降序")
    await desc?.trigger("click")
    expect(workspaceTree.setWorkspaceSortDirection).toHaveBeenCalledWith("desc")

    wrapper.unmount()
  })

  it("closes context menu on Escape key", async () => {
    const { plugin } = createPluginMock()
    const wrapper = mount(CanvasDock, {
      props: {
        plugin: plugin as any,
      },
    })
    await wrapper.vm.$nextTick()

    await wrapper.find(".workspace-tree__file").trigger("contextmenu")
    expect(document.body.querySelector(".workspace-context-menu")).not.toBeNull()

    const event = new KeyboardEvent("keydown", { key: "Escape" })
    document.dispatchEvent(event)
    await wrapper.vm.$nextTick()

    expect(document.body.querySelector(".workspace-context-menu")).toBeNull()
    wrapper.unmount()
  })

  it("uses transparent theme-adapted styles and native KMind-like classes", () => {
    const dockSource = readFileSync(
      resolve(__dirname, "../src/components/canvas/CanvasDock.vue"),
      "utf-8",
    ).replace(/\r\n/g, "\n")
    const treeSource = readFileSync(
      resolve(__dirname, "../src/components/canvas/CanvasWorkspaceTree.vue"),
      "utf-8",
    ).replace(/\r\n/g, "\n")

    expect(dockSource).toContain(".layout__dockl .canvas-shell")
    expect(dockSource).toContain(".layout__dockl .canvas-shell.canvas-dock")
    expect(dockSource).toContain("background: transparent;")
    expect(dockSource).toContain("--canvas-inspector-bg: transparent;")
    expect(dockSource).toContain("block__icons canvas-dock__header")
    expect(dockSource).toContain(".canvas-dock__actions")
    expect(dockSource).toContain("gap: 2px;")
    expect(dockSource).toContain("width: 26px;")
    expect(dockSource).toContain("height: 26px;")
    expect(dockSource).not.toContain("fn__space")
    expect(dockSource).not.toContain("inspector__tab")
    expect(dockSource).not.toContain("inspector__section")
    expect(dockSource).not.toContain("recent-list")

    expect(treeSource).toContain("b3-list-item")
    expect(treeSource).toContain("b3-list-item__text")
    expect(treeSource).toContain("b3-list-item__action")
    expect(treeSource).toContain("var(--b3-list-hover)")
    expect(treeSource).not.toContain("recent-list")
  })
})
