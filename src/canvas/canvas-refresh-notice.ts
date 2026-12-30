/**
 * 画布外部刷新提示条。
 *
 * 为什么不用 showMessage：思源的消息条无法带操作按钮，而这里需要在
 * 「自动刷新」后给一次「撤销」、在「仅提示」模式下给一次「刷新」。
 * 提示条挂在 body 上、同一时刻只保留一条，鼠标悬停时暂停倒计时。
 */
export interface CanvasRefreshNoticeOptions {
  message: string
  actionLabel: string
  onAction: () => void
  /** 自动消失时间，默认 10000ms */
  durationMs?: number
  /** 关闭按钮的无障碍文案 */
  closeLabel?: string
}

export interface CanvasRefreshNoticeHandle {
  dismiss: () => void
}

let activeDismiss: (() => void) | null = null

export function showCanvasRefreshNotice(options: CanvasRefreshNoticeOptions): CanvasRefreshNoticeHandle {
  activeDismiss?.()
  activeDismiss = null

  if (typeof document === "undefined") {
    return { dismiss: () => {} }
  }

  const root = document.createElement("div")
  root.className = "canvas-refresh-notice"
  root.setAttribute("role", "status")

  const text = document.createElement("span")
  text.className = "canvas-refresh-notice__text"
  text.textContent = options.message

  const action = document.createElement("button")
  action.type = "button"
  action.className = "canvas-refresh-notice__action b3-button b3-button--text"
  action.textContent = options.actionLabel

  const close = document.createElement("button")
  close.type = "button"
  close.className = "canvas-refresh-notice__close"
  close.setAttribute("aria-label", options.closeLabel ?? "关闭")
  close.textContent = "×"

  root.append(text, action, close)

  let timer: ReturnType<typeof setTimeout> | null = null
  const dismiss = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    root.remove()
    if (activeDismiss === dismiss) {
      activeDismiss = null
    }
  }

  const schedule = (durationMs: number) => {
    if (timer !== null) {
      clearTimeout(timer)
    }
    timer = setTimeout(dismiss, Math.max(2000, durationMs))
  }

  action.addEventListener("click", (event) => {
    event.stopPropagation()
    dismiss()
    options.onAction()
  })
  close.addEventListener("click", (event) => {
    event.stopPropagation()
    dismiss()
  })
  root.addEventListener("pointerenter", () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  })
  root.addEventListener("pointerleave", () => {
    if (!root.isConnected) {
      return
    }
    schedule(options.durationMs ?? 10000)
  })

  document.body.appendChild(root)
  schedule(options.durationMs ?? 10000)
  activeDismiss = dismiss

  return { dismiss }
}
