/**
 * 画布网格与卡片尺寸基准。
 *
 * 背景圆点间距 = 一行文字的行高（22px），卡片上下非内容部分（body 上下内边距
 * 10px × 2 + 上下边框 1px × 2）也正好等于一个单位，因此：
 *
 * - 一行文字的卡片高 = 2 个单位（44px），两行 = 3 个单位（66px）；
 * - 拖动、缩放都按单位吸附，卡片边缘始终落在圆点上。
 */

/** 一个网格单位：既是背景圆点间距，也是一行文字的行高。 */
export const CANVAS_GRID_UNIT = 22

/** 卡片上下非内容部分的总高度（内边距 + 边框），与一个网格单位等值。 */
export const CANVAS_NODE_CHROME = 22

/** 卡片内容区的最小行数。 */
export const CANVAS_MIN_CONTENT_LINES = 1

/** 把任意坐标吸附到最近的网格线。 */
export function snapCanvasGrid(value: number): number {
  return Math.round(value / CANVAS_GRID_UNIT) * CANVAS_GRID_UNIT
}

/** 把尺寸吸附到最近的整单位，并保证不小于最小尺寸。 */
export function snapCanvasGridSize(value: number, minimum = CANVAS_GRID_UNIT * 2): number {
  const snapped = Math.round(value / CANVAS_GRID_UNIT) * CANVAS_GRID_UNIT
  return Math.max(minimum, snapped)
}

/**
 * 按行数推算卡片高度：上下留白占一个单位，之后每行一个单位。
 * 一行 = 2 个单位，两行 = 3 个单位，与圆点间距严格对齐。
 */
export function canvasNodeHeightForLines(lines: number): number {
  const safeLines = Math.max(CANVAS_MIN_CONTENT_LINES, Math.round(lines))
  return CANVAS_NODE_CHROME + safeLines * CANVAS_GRID_UNIT
}
