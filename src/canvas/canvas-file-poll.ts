/**
 * 轮询磁盘上的画布文件，外部（例如 AI 通过 MCP 写入、其他窗口保存）改动后自动刷新编辑器。
 *
 * 之所以轮询而不是依赖内核事件：画布文件属于插件数据目录，内核不会为它派发 ws 变更事件。
 */
export interface CanvasFilePollOptions {
  /** 轮询间隔，默认 1200ms */
  intervalMs?: number
  /** 读取磁盘原文，返回 null 表示文件不存在或读取失败 */
  readFile: () => Promise<string | null>
  /** 编辑器认为磁盘上当前应有的原文（通常是 lastSavedRaw） */
  getKnownRaw: () => string
  /** 是否存在未保存改动 */
  isDirty: () => boolean
  /** 页面不可见时跳过轮询，默认读取 document.visibilityState */
  isHidden?: () => boolean
  /** 磁盘内容与编辑器不一致且没有未保存改动时调用，参数为磁盘原文 */
  onReload: (raw: string) => void
  /** 有未保存改动时发现磁盘变化，只提示一次，避免覆盖用户改动 */
  onBlockedChange?: () => void
}

function defaultIsHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden"
}

export function startCanvasFilePoll(options: CanvasFilePollOptions): () => void {
  const intervalMs = Math.max(200, options.intervalMs ?? 1200)
  const isHidden = options.isHidden ?? defaultIsHidden
  let stopped = false
  let inFlight = false
  let blockedNotified = false

  const tick = async () => {
    if (stopped || inFlight) {
      return
    }
    if (isHidden()) {
      return
    }
    inFlight = true
    try {
      const raw = await options.readFile()
      if (stopped || typeof raw !== "string") {
        return
      }
      if (raw === options.getKnownRaw()) {
        blockedNotified = false
        return
      }
      if (options.isDirty()) {
        if (!blockedNotified) {
          blockedNotified = true
          options.onBlockedChange?.()
        }
        return
      }
      blockedNotified = false
      options.onReload(raw)
    } catch {
      // 文件被删除、路径暂时不可用等情况静默跳过，下一轮继续
    } finally {
      inFlight = false
    }
  }

  const timer = setInterval(() => {
    void tick()
  }, intervalMs)

  return () => {
    stopped = true
    clearInterval(timer)
  }
}
