import {
  describe,
  expect,
  it,
} from "vitest"

import { createCanvasBoardMetrics } from "@/canvas/board"

describe("canvas board metrics", () => {
  it("keeps the board origin on the canvas grid so card borders meet the dots", () => {
    const metrics = createCanvasBoardMetrics([])
    expect(-metrics.left % 22).toBe(0)
    expect(-metrics.top % 22).toBe(0)
  })

  it("expands the board to contain imported canvases that exceed the default height", () => {
    const metrics = createCanvasBoardMetrics([
      {
        id: "n1",
        type: "text",
        text: "top",
        x: -520,
        y: -843,
        width: 250,
        height: 361,
      },
      {
        id: "n2",
        type: "text",
        text: "bottom",
        x: -244,
        y: 2644,
        width: 276,
        height: 347,
      },
    ])

    expect(metrics.top).toBe(-2112)
    expect(metrics.height).toBeGreaterThan(5091)
    expect(metrics.width).toBe(5632)
  })
})
