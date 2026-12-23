import type { PointDto } from "@/engine/types";

/** The board's drawing, in the units of its SVG's viewBox. */

export const BOARD_SIZE = 15;
/** The distance between two lines. */
export const CELL = 40;
export const VIEW_SIZE = CELL * (BOARD_SIZE + 1);
export const STONE_RADIUS = CELL * 0.455;

export function posX(x: number): number {
  return CELL + x * CELL;
}

export function posY(y: number): number {
  return CELL + (BOARD_SIZE - 1 - y) * CELL;
}

/** The point of the board nearest to the pointer, `null` off the board. */
export function pointAt(e: React.MouseEvent<SVGSVGElement>): PointDto | null {
  const rect = e.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_SIZE;
  const svgY = ((e.clientY - rect.top) / rect.height) * VIEW_SIZE;
  const x = Math.round((svgX - CELL) / CELL);
  const y = Math.round(BOARD_SIZE - 1 - (svgY - CELL) / CELL);
  const onBoard = x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
  return onBoard ? { x, y } : null;
}
