/**
 * Dock 文档树的自动刷新：
 * 思源自带的智能体（或任何外部进程）往工作区写入新的 `.canvas` 文件后，
 * 内核会通过 `ws-main` 广播消息；插件此前只在挂载和自身操作后刷新目录，
 * 于是智能体生成的文件要手动点刷新才可见。
 *
 * 这里把「事件驱动 + 兜底轮询 + 窗口回焦」三种触发合并成一条去抖/节流的刷新流水线。
 */

export const WORKSPACE_TREE_CHANGED_EVENT = "siyuan-canvas-workspace-files-changed"

/** 纯内容编辑类指令，与文件目录无关，直接忽略以免频繁刷新。 */
const IGNORED_WS_COMMANDS = new Set([
  "transactions",
  "progress",
  "syncProgress",
])

export interface WorkspaceEventBus {
  on?: (event: string, handler: (payload: unknown) => void) => void
  off?: (event: string, handler: (payload: unknown) => void) => void
}

export interface WorkspaceTreeAutoRefreshOptions {
  /** 实际执行刷新（通常是读取画布目录并替换树数据）。 */
  onRefresh: () => void | Promise<void>
  eventBus?: WorkspaceEventBus | null
  /** 合并连续事件的去抖时长，默认 700ms。 */
  debounceMs?: number
  /** 两次刷新之间的最小间隔，默认 2500ms。 */
  minIntervalMs?: number
  /** 兜底轮询间隔；<= 0 关闭轮询，默认 20000ms。 */
  pollIntervalMs?: number
  /** 额外护栏，例如拖拽排序期间返回 false 跳过本次刷新。 */
  shouldRefresh?: () => boolean
  windowRef?: WorkspaceWindowLike | null
  documentRef?: WorkspaceDocumentLike | null
  now?: () => number
}

export interface WorkspaceWindowLike {
  addEventListener?: (type: string, listener: () => void) => void
  removeEventListener?: (type: string, listener: () => void) => void
  setTimeout?: (handler: () => void, timeout?: number) => unknown
  clearTimeout?: (handle: unknown) => void
  setInterval?: (handler: () => void, timeout?: number) => unknown
  clearInterval?: (handle: unknown) => void
}

export interface WorkspaceDocumentLike {
  hidden?: boolean
  addEventListener?: (type: string, listener: () => void) => void
  removeEventListener?: (type: string, listener: () => void) => void
}

export interface WorkspaceTreeAutoRefresh {
  start: () => void
  stop: () => void
  /** 手动排一次刷新（同样会走去抖与节流）。 */
  schedule: () => void
  /** 是否有待执行的刷新。 */
  isPending: () => boolean
}

export function isIgnoredWorkspaceTreeCommand(command: unknown): boolean {
  return typeof command === "string" && IGNORED_WS_COMMANDS.has(command)
}

/** 思源的 eventBus 以 CustomEvent 派发，负载在 detail 上；部分调用直接传原始对象，两种都兼容。 */
export function readWorkspaceTreeEventCommand(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return ""
  }
  const detail = (payload as { detail?: unknown }).detail
  const source = detail && typeof detail === "object" ? detail : payload
  const cmd = (source as { cmd?: unknown }).cmd
  return typeof cmd === "string" ? cmd : ""
}

export function createWorkspaceTreeAutoRefresh(
  options: WorkspaceTreeAutoRefreshOptions,
): WorkspaceTreeAutoRefresh {
  const debounceMs = Math.max(0, options.debounceMs ?? 700)
  const minIntervalMs = Math.max(0, options.minIntervalMs ?? 2500)
  const pollIntervalMs = options.pollIntervalMs ?? 20000
  const now = options.now ?? (() => Date.now())
  const win = options.windowRef ?? (typeof window !== "undefined" ? window : null)
  const doc = options.documentRef ?? (typeof document !== "undefined" ? document : null)

  let started = false
  let timer: unknown = null
  let pollTimer: unknown = null
  let lastRunAt = Number.NEGATIVE_INFINITY

  const canRefresh = () => {
    if (doc?.hidden) {
      return false
    }
    if (options.shouldRefresh && !options.shouldRefresh()) {
      return false
    }
    return true
  }

  const flush = () => {
    lastRunAt = now()
    try {
      void options.onRefresh()
    }
    catch (error) {
      console.error("[Canvas] 自动刷新文档树失败", error)
    }
  }

  const schedule = () => {
    if (!started || timer !== null || !canRefresh()) {
      return
    }

    timer = win?.setTimeout?.(() => {
      timer = null
      const wait = minIntervalMs - (now() - lastRunAt)
      if (wait > 0) {
        timer = win?.setTimeout?.(() => {
          timer = null
          flush()
        }, wait) ?? null
        return
      }
      flush()
    }, debounceMs) ?? null
  }

  const handleWsMain = (payload: unknown) => {
    if (isIgnoredWorkspaceTreeCommand(readWorkspaceTreeEventCommand(payload))) {
      return
    }
    schedule()
  }

  const handleVisibilityChange = () => {
    if (!doc?.hidden) {
      schedule()
    }
  }

  const start = () => {
    if (started) {
      return
    }
    started = true

    options.eventBus?.on?.("ws-main", handleWsMain)
    win?.addEventListener?.("focus", schedule)
    doc?.addEventListener?.("visibilitychange", handleVisibilityChange)

    if (pollIntervalMs > 0) {
      pollTimer = win?.setInterval?.(() => {
        if (!doc?.hidden) {
          schedule()
        }
      }, pollIntervalMs) ?? null
    }
  }

  const stop = () => {
    if (!started) {
      return
    }
    started = false

    options.eventBus?.off?.("ws-main", handleWsMain)
    win?.removeEventListener?.("focus", schedule)
    doc?.removeEventListener?.("visibilitychange", handleVisibilityChange)

    // win 可能是真实 window（其 clearTimeout 只接受 number），这里按自身的最小接口调用。
    const windowLike = win as WorkspaceWindowLike | null | undefined
    if (timer !== null) {
      windowLike?.clearTimeout?.(timer)
      timer = null
    }
    if (pollTimer !== null) {
      windowLike?.clearInterval?.(pollTimer)
      pollTimer = null
    }
  }

  return {
    start,
    stop,
    schedule,
    isPending: () => timer !== null,
  }
}
