import {
  createWorkspaceTreeAutoRefresh,
  isIgnoredWorkspaceTreeCommand,
  readWorkspaceTreeEventCommand,
  type WorkspaceDocumentLike,
  type WorkspaceEventBus,
  type WorkspaceWindowLike,
} from "@/canvas/workspace-tree-refresh"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

interface FakeBus extends WorkspaceEventBus {
  emit: (event: string, payload: unknown) => void
  listenerCount: () => number
}

function createFakeBus(): FakeBus {
  const handlers = new Map<string, Set<(payload: unknown) => void>>()
  return {
    on(event, handler) {
      const set = handlers.get(event) ?? new Set()
      set.add(handler)
      handlers.set(event, set)
    },
    off(event, handler) {
      handlers.get(event)?.delete(handler)
    },
    emit(event, payload) {
      handlers.get(event)?.forEach(handler => handler(payload))
    },
    listenerCount() {
      let total = 0
      handlers.forEach(set => {
        total += set.size
      })
      return total
    },
  }
}

describe("workspaceTreeRefresh", () => {
  let bus: FakeBus
  let doc: WorkspaceDocumentLike & { fire: (type: string) => void }
  let win: WorkspaceWindowLike

  beforeEach(() => {
    vi.useFakeTimers()
    bus = createFakeBus()
    const docListeners = new Map<string, Set<() => void>>()
    doc = {
      hidden: false,
      addEventListener(type, listener) {
        const set = docListeners.get(type) ?? new Set()
        set.add(listener)
        docListeners.set(type, set)
      },
      removeEventListener(type, listener) {
        docListeners.get(type)?.delete(listener)
      },
      fire(type) {
        docListeners.get(type)?.forEach(listener => listener())
      },
    }
    win = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setTimeout: vi.fn((handler: () => void, timeout?: number) =>
        globalThis.setTimeout(handler, timeout) as unknown),
      clearTimeout: vi.fn((handle: unknown) =>
        globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>)),
      setInterval: vi.fn((handler: () => void, timeout?: number) =>
        globalThis.setInterval(handler, timeout) as unknown),
      clearInterval: vi.fn((handle: unknown) =>
        globalThis.clearInterval(handle as ReturnType<typeof setInterval>)),
    }
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("把连续的 ws-main 事件合并成一次刷新", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 0,
    })
    auto.start()

    bus.emit("ws-main", { cmd: "filetree" })
    bus.emit("ws-main", { cmd: "create" })
    bus.emit("ws-main", { cmd: "rename" })
    expect(onRefresh).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(120)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    auto.stop()
  })

  it("忽略纯内容编辑类指令", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 0,
    })
    auto.start()

    bus.emit("ws-main", { cmd: "transactions" })
    bus.emit("ws-main", { cmd: "progress", data: 0.5 })
    await vi.advanceTimersByTimeAsync(200)

    expect(onRefresh).not.toHaveBeenCalled()
    expect(isIgnoredWorkspaceTreeCommand("transactions")).toBe(true)
    expect(isIgnoredWorkspaceTreeCommand("filetree")).toBe(false)
    auto.stop()
  })

  it("兼容 CustomEvent.detail 形式的事件负载", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 0,
    })
    auto.start()

    expect(readWorkspaceTreeEventCommand({ detail: { cmd: "filetree" } })).toBe("filetree")
    expect(readWorkspaceTreeEventCommand({ cmd: "create" })).toBe("create")
    expect(readWorkspaceTreeEventCommand(null)).toBe("")

    bus.emit("ws-main", { detail: { cmd: "transactions" } })
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).not.toHaveBeenCalled()

    bus.emit("ws-main", { detail: { cmd: "create" } })
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    auto.stop()
  })

  it("页面处于后台时不刷新", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 0,
    })
    auto.start()
    doc.hidden = true

    bus.emit("ws-main", { cmd: "filetree" })
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).not.toHaveBeenCalled()

    doc.hidden = false
    doc.fire("visibilitychange")
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    auto.stop()
  })

  it("shouldRefresh 返回 false 时跳过（例如拖拽中）", async () => {
    const onRefresh = vi.fn()
    let dragging = true
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 0,
      shouldRefresh: () => !dragging,
    })
    auto.start()

    bus.emit("ws-main", { cmd: "filetree" })
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).not.toHaveBeenCalled()

    dragging = false
    auto.schedule()
    await vi.advanceTimersByTimeAsync(300)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    auto.stop()
  })

  it("遵守两次刷新之间的最小间隔", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 50,
      minIntervalMs: 1000,
      pollIntervalMs: 0,
    })
    auto.start()

    bus.emit("ws-main", { cmd: "filetree" })
    await vi.advanceTimersByTimeAsync(100)
    expect(onRefresh).toHaveBeenCalledTimes(1)

    bus.emit("ws-main", { cmd: "filetree" })
    await vi.advanceTimersByTimeAsync(200)
    expect(onRefresh).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1200)
    expect(onRefresh).toHaveBeenCalledTimes(2)
    auto.stop()
  })

  it("保底轮询会在可见时触发刷新", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 50,
      minIntervalMs: 0,
      pollIntervalMs: 500,
    })
    auto.start()

    await vi.advanceTimersByTimeAsync(600)
    expect(onRefresh).toHaveBeenCalled()

    doc.hidden = true
    onRefresh.mockClear()
    await vi.advanceTimersByTimeAsync(1200)
    expect(onRefresh).not.toHaveBeenCalled()
    auto.stop()
  })

  it("stop 后解绑监听并清除定时器", async () => {
    const onRefresh = vi.fn()
    const auto = createWorkspaceTreeAutoRefresh({
      onRefresh,
      eventBus: bus,
      windowRef: win,
      documentRef: doc,
      debounceMs: 100,
      minIntervalMs: 0,
      pollIntervalMs: 500,
    })
    auto.start()
    expect(bus.listenerCount()).toBe(1)

    bus.emit("ws-main", { cmd: "filetree" })
    auto.stop()
    expect(bus.listenerCount()).toBe(0)
    expect(auto.isPending()).toBe(false)

    await vi.advanceTimersByTimeAsync(2000)
    expect(onRefresh).not.toHaveBeenCalled()
    expect(win.clearInterval).toHaveBeenCalled()
  })
})
