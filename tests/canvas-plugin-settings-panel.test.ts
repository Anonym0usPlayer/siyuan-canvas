/* @vitest-environment jsdom */

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

const { fetchSyncPostMock } = vi.hoisted(() => ({ fetchSyncPostMock: vi.fn() }))

vi.mock("siyuan", () => ({
  confirm: vi.fn(),
  fetchSyncPost: fetchSyncPostMock,
  showMessage: vi.fn(),
}))

import { createDefaultCanvasPluginSettings } from "@/canvas/plugin-data"
import { openCanvasPluginSettingsPanel } from "@/canvas/plugin-settings-panel"

class MockSetting {
  public root = document.createElement("div")
  public open = vi.fn()

  constructor() {
    document.body.appendChild(this.root)
  }

  addItem(item: {
    actionElement?: HTMLElement
    createActionElement?: () => HTMLElement
    description?: string
    title?: string
  }) {
    const wrapper = document.createElement("div")
    wrapper.className = "b3-label"
    const el = item.createActionElement ? item.createActionElement() : item.actionElement
    if (el) {
      wrapper.appendChild(el)
    }
    this.root.appendChild(wrapper)
  }
}

describe("openCanvasPluginSettingsPanel", () => {
  beforeEach(() => {
    document.head.innerHTML = ""
    document.body.innerHTML = ""
    vi.clearAllMocks()
    ;(window as any).siyuan = { config: { system: { workspaceDir: "" } } }
  })

  it("deduplicates window ai-config-changed listeners across openings and auto-cleans on DOM removal", async () => {
    const addSpy = vi.spyOn(window, "addEventListener")
    const removeSpy = vi.spyOn(window, "removeEventListener")

    const createSetting = () => new MockSetting() as any

    const first = openCanvasPluginSettingsPanel({
      createSetting,
      getSettings: () => createDefaultCanvasPluginSettings(),
      pluginName: "siyuan-canvas",
      saveSettings: vi.fn(async () => {}),
      t: (key: string) => key,
    }) as unknown as MockSetting

    const second = openCanvasPluginSettingsPanel({
      createSetting,
      getSettings: () => createDefaultCanvasPluginSettings(),
      pluginName: "siyuan-canvas",
      saveSettings: vi.fn(async () => {}),
      t: (key: string) => key,
    }) as unknown as MockSetting

    expect(addSpy.mock.calls.filter(c => c[0] === "siyuan-canvas:ai-config-changed")).toHaveLength(2)
    expect(removeSpy.mock.calls.filter(c => c[0] === "siyuan-canvas:ai-config-changed")).toHaveLength(1)

    // Remove DOM containers without firing custom events -> MutationObserver cleans up listener automatically
    first.root.remove()
    second.root.remove()
    await vi.waitFor(() => {
      expect(removeSpy.mock.calls.filter(c => c[0] === "siyuan-canvas:ai-config-changed").length).toBeGreaterThanOrEqual(2)
    })
    addSpy.mockRestore()
    removeSpy.mockRestore()
  })

  it("工作区路径为空时回退到 getWorkspaces，MCP 区块不再提示不可用", async () => {
    fetchSyncPostMock.mockImplementation(async (url: string) => {
      if (url === "/api/system/getConf") {
        return { code: 0, data: { conf: { system: { workspaceDir: "" } } } }
      }
      if (url === "/api/system/getWorkspaces") {
        return { code: 0, data: [{ path: "/tmp/ws", closed: false }] }
      }
      if (url === "/api/setting/getAI") {
        return { code: 0, data: { mcp: { servers: [] } } }
      }
      return { code: 0, data: {} }
    })

    openCanvasPluginSettingsPanel({
      createSetting: () => new MockSetting() as any,
      getSettings: () => createDefaultCanvasPluginSettings(),
      pluginName: "siyuan-canvas",
      saveSettings: vi.fn(async () => {}),
      t: (key: string) => key,
    })

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain("settingsAiMcpToolsNotRegisteredShort")
    })
    expect(document.body.textContent).not.toContain("settingsAiMcpToolsNoWorkspace")

    // 清理面板，避免 MutationObserver 在 jsdom 销毁后回调。
    document.body.innerHTML = ""
    await vi.waitFor(() => {
      expect(document.body.querySelector('[data-ai-action="mcp-register"]')).toBeNull()
    })
  })
})
