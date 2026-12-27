import {
  describe,
  expect,
  it,
} from "vitest"

import { getCanvasIconMarkup } from "@/components/canvas/canvas-icon"

describe("canvas icon registry", () => {
  it("uses native-style outline icons for expand-all and collapse-all", () => {
    const expand = getCanvasIconMarkup("expand-all")
    const collapse = getCanvasIconMarkup("collapse-all")

    expect(expand).toContain("viewBox=\"1 1 22 22\"")
    expect(expand).toContain("stroke-width=\"1.7\"")
    expect(expand).toContain("m15 8 3-3 3 3")
    expect(collapse).toContain("stroke-width=\"1.7\"")
    expect(collapse).toContain("m15 5 3 3 3-3")
    expect(expand).not.toBe(collapse)
  })
})
