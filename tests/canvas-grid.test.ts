import { describe, expect, it } from 'vitest'
import {
  CANVAS_GRID_UNIT,
  CANVAS_MIN_CONTENT_LINES,
  CANVAS_NODE_CHROME,
  canvasNodeHeightForLines,
  snapCanvasGrid,
  snapCanvasGridSize,
} from '../src/canvas/grid'

describe('canvas grid', () => {
  it('以 22px 作为网格单位，卡片上下留白也占一个单位', () => {
    expect(CANVAS_GRID_UNIT).toBe(22)
    expect(CANVAS_NODE_CHROME).toBe(CANVAS_GRID_UNIT)
    expect(CANVAS_MIN_CONTENT_LINES).toBe(1)
  })

  it('把坐标吸附到最近的网格线', () => {
    expect(snapCanvasGrid(0)).toBe(0)
    expect(snapCanvasGrid(10)).toBe(0)
    expect(snapCanvasGrid(11)).toBe(22)
    expect(snapCanvasGrid(23)).toBe(22)
    expect(snapCanvasGrid(-33)).toBe(-22)
  })

  it('尺寸吸附到整单位且不小于最小值', () => {
    expect(snapCanvasGridSize(160)).toBe(154)
    expect(snapCanvasGridSize(161)).toBe(154)
    expect(snapCanvasGridSize(172)).toBe(176)
    expect(snapCanvasGridSize(10)).toBe(44)
    expect(snapCanvasGridSize(10, 66)).toBe(66)
  })

  it('按行数推算高度：一行两个单位，之后每行加一个单位', () => {
    expect(canvasNodeHeightForLines(1)).toBe(44)
    expect(canvasNodeHeightForLines(2)).toBe(66)
    expect(canvasNodeHeightForLines(3)).toBe(88)
    expect(canvasNodeHeightForLines(0)).toBe(44)
    expect(canvasNodeHeightForLines(2.4)).toBe(canvasNodeHeightForLines(2))
  })
})
