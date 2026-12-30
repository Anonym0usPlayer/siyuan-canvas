import { CANVAS_GRID_UNIT } from "@/canvas/grid"
import type { CanvasNode } from "@/canvas/types"

export interface CanvasBoardMetrics {
  height: number
  left: number
  top: number
  width: number
}

const DEFAULT_BOARD_HEIGHT = 4200
const DEFAULT_BOARD_WIDTH = 5600
const DEFAULT_PADDING = 480

/** 板面原点必须落在网格上，否则卡片边框会与背景圆点差半个格距。 */
function snapBoardOrigin(halfExtent: number): number {
  return Math.ceil(halfExtent / CANVAS_GRID_UNIT) * CANVAS_GRID_UNIT
}

export function createCanvasBoardMetrics(
  nodes: CanvasNode[],
  options: {
    minHeight?: number
    minWidth?: number
    padding?: number
  } = {},
): CanvasBoardMetrics {
  const minHeight = options.minHeight ?? DEFAULT_BOARD_HEIGHT
  const minWidth = options.minWidth ?? DEFAULT_BOARD_WIDTH
  const padding = options.padding ?? DEFAULT_PADDING

  const originX = snapBoardOrigin(minWidth / 2)
  const originY = snapBoardOrigin(minHeight / 2)

  if (nodes.length === 0) {
    return {
      height: originY * 2,
      left: -originX,
      top: -originY,
      width: originX * 2,
    }
  }

  const left = -originX
  const top = -originY
  const maxNodeX = Math.max(...nodes.map((node) => node.x + node.width))
  const maxNodeY = Math.max(...nodes.map((node) => node.y + node.height))

  const right = Math.max(originX, maxNodeX + padding)
  const bottom = Math.max(originY, maxNodeY + padding)

  return {
    height: bottom - top,
    left,
    top,
    width: right - left,
  }
}

export function toBoardX(board: CanvasBoardMetrics, x: number): number {
  return x - board.left
}

export function toBoardY(board: CanvasBoardMetrics, y: number): number {
  return y - board.top
}
