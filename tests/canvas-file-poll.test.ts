import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { startCanvasFilePoll } from "@/canvas/canvas-file-poll"

describe("startCanvasFilePoll", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("磁盘内容与编辑器一致时不刷新", async () => {
    const onReload = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => "{\"nodes\":[]}",
      getKnownRaw: () => "{\"nodes\":[]}",
      isDirty: () => false,
      isHidden: () => false,
      onReload,
    })
    await vi.advanceTimersByTimeAsync(350)
    expect(onReload).not.toHaveBeenCalled()
    stop()
  })

  it("外部写入后自动刷新", async () => {
    let raw = "old"
    const onReload = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => raw,
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => false,
      onReload,
    })
    await vi.advanceTimersByTimeAsync(150)
    expect(onReload).not.toHaveBeenCalled()
    raw = "new"
    await vi.advanceTimersByTimeAsync(150)
    expect(onReload).toHaveBeenCalledWith("new")
    stop()
  })

  it("有未保存改动时只提示一次，不覆盖用户内容", async () => {
    let raw = "old"
    const onReload = vi.fn()
    const onBlockedChange = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => raw,
      getKnownRaw: () => "old",
      isDirty: () => true,
      isHidden: () => false,
      onReload,
      onBlockedChange,
    })
    await vi.advanceTimersByTimeAsync(150)
    raw = "new"
    await vi.advanceTimersByTimeAsync(500)
    expect(onBlockedChange).toHaveBeenCalledTimes(1)
    expect(onReload).not.toHaveBeenCalled()
    stop()
  })

  it("页面不可见或读取失败时跳过", async () => {
    const onReload = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => {
        throw new Error("not found")
      },
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => true,
      onReload,
    })
    await vi.advanceTimersByTimeAsync(500)
    expect(onReload).not.toHaveBeenCalled()
    stop()
  })

  it("停止后不再轮询", async () => {
    let raw = "old"
    const onReload = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => raw,
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => false,
      onReload,
    })
    stop()
    raw = "new"
    await vi.advanceTimersByTimeAsync(500)
    expect(onReload).not.toHaveBeenCalled()
  })

  it("指纹未变化时跳过读取全文", async () => {
    const readFile = vi.fn(async () => "old")
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile,
      readMeta: async () => "1798608784",
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => false,
      onReload: vi.fn(),
    })
    // 第一次 tick 读全文，之后指纹不变即跳过
    await vi.advanceTimersByTimeAsync(450)
    expect(readFile).toHaveBeenCalledTimes(1)
    stop()
  })

  it("指纹长期未变化时兜底读取全文", async () => {
    const readFile = vi.fn(async () => "old")
    const stop = startCanvasFilePoll({
      intervalMs: 200,
      readFile,
      readMeta: async () => "1798608784",
      metaSkipLimit: 2,
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => false,
      onReload: vi.fn(),
    })
    // intervalMs 下限 200ms：tick1 读、tick2/tick3 跳过、tick4 兜底读
    await vi.advanceTimersByTimeAsync(800)
    expect(readFile.mock.calls.length).toBeGreaterThanOrEqual(2)
    stop()
  })

  it("指纹变化后读取到新内容并刷新", async () => {
    let raw = "old"
    let meta = "1"
    const onReload = vi.fn()
    const stop = startCanvasFilePoll({
      intervalMs: 100,
      readFile: async () => raw,
      readMeta: async () => meta,
      getKnownRaw: () => "old",
      isDirty: () => false,
      isHidden: () => false,
      onReload,
    })
    await vi.advanceTimersByTimeAsync(250)
    expect(onReload).not.toHaveBeenCalled()
    raw = "new"
    meta = "2"
    await vi.advanceTimersByTimeAsync(150)
    expect(onReload).toHaveBeenCalledWith("new")
    stop()
  })
})
