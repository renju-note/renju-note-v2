import type { PlayerDto, PointDto } from "@/engine/types";

export function pointToNotation(p: PointDto): string {
  return `${String.fromCharCode(65 + p.x)}${p.y + 1}`;
}

export function movesKey(moves: PointDto[]): string {
  return moves.map((p) => `${p.x},${p.y}`).join(";");
}

/** Whether `a` and `b` are the same point. */
export function samePoint(a: PointDto, b: PointDto): boolean {
  return a.x === b.x && a.y === b.y;
}

export function opponentOf(turn: PlayerDto): PlayerDto {
  return turn === "black" ? "white" : "black";
}

/** A colour's name, as the app writes it. */
export function colorName(color: PlayerDto): "Black" | "White" {
  return color === "black" ? "Black" : "White";
}
