import type {
  ExtraStoneDto,
  MateAnswerDto,
  MateEndDto,
  MateQueryDto,
  PlayerDto,
  PointDto,
  SetupDto,
  SolveModeDto,
  StoneDto,
} from "@/engine/types";
import { movesKey, opponentOf } from "@/lib/points";

/** The modes the Mate tab offers: VCT by df-pn, and VCF by DFS. */
export const SOLVE_MODES: { id: SolveModeDto; label: string }[] = [
  { id: "vctDfpns", label: "VCT" },
  { id: "vcf", label: "VCF" },
];

export function solveModeLabel(mode: SolveModeDto): string {
  return SOLVE_MODES.find((m) => m.id === mode)?.label ?? mode;
}

/** A finished quintet call, kept with the position it was asked on. */
export interface MateRun {
  /** The position's `mateKey`: its moves and the stones added. */
  movesKey: string;
  ply: number;
  turn: PlayerDto;
  query: MateQueryDto;
  answer: MateAnswerDto;
  nodes: number;
  elapsedMs: number;
}

/** The current mate line of Mate mode: a mate found with the attacker to
 * move, from the position it was asked on (its base), with the defender's
 * moves off the original answer solved again since. */
export interface MateLine {
  /** The call that found the mate on the base. */
  run: MateRun;
  baseMoves: PointDto[];
  /** The stones added to the base. */
  extra: ExtraStoneDto[];
  /** The attacker's move first. */
  path: PointDto[];
  end: MateEndDto;
}

/** The key of a position of the Mate tab: its moves, and the stones added
 * outside them in any order. With none added, its `movesKey`. */
export function mateKey(moves: PointDto[], extra: ExtraStoneDto[]): string {
  if (extra.length === 0) return movesKey(moves);
  const added = extra
    .map((s) => `${s.player[0]}${s.point.x},${s.point.y}`)
    .sort()
    .join(";");
  return `${movesKey(moves)}|${added}`;
}

/** The key a mate line is kept under: its base (a `mateKey`) and its
 * attacker. */
export function mateLineKey(positionKey: string, attacker: PlayerDto): string {
  return `${positionKey}#${attacker}`;
}

/** The board's setup for walking `line`: its added stones, and a pass after
 * the base when its attacker is not to move there. */
export function mateLineSetup(line: MateLine): SetupDto {
  return {
    stones: line.extra,
    passAt:
      line.run.query.attacker === line.run.turn ? null : line.baseMoves.length,
  };
}

/** A straight run of stones on the board, from one end point to the other. */
export interface BoardSegment {
  from: PointDto;
  to: PointDto;
}

/** The directions of the board's lines, one way each. */
export const LINE_DIRECTIONS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

/**
 * Where the mate of `path` (played from `stones`, `attacker` first) ends in
 * a straight four or a five: the straight four, from one empty end to the
 * other, when its two fours make one, else each five the attacker can make
 * (with the last move of `path`, or at the end's points).
 */
export function mateFinishSegments(
  stones: StoneDto[],
  path: PointDto[],
  attacker: PlayerDto,
  end: MateEndDto,
): BoardSegment[] {
  const key = (x: number, y: number) => `${x},${y}`;
  const board = new Map<string, PlayerDto>();
  for (const s of stones) board.set(key(s.point.x, s.point.y), s.player);
  path.forEach((p, i) =>
    board.set(key(p.x, p.y), i % 2 === 0 ? attacker : opponentOf(attacker)),
  );
  const isAttacker = (x: number, y: number) =>
    board.get(key(x, y)) === attacker;

  /** The fives through `p`, with an attacker's stone there. */
  const fivesAt = (p: PointDto): BoardSegment[] =>
    LINE_DIRECTIONS.flatMap(([dx, dy]) => {
      let back = 0;
      while (isAttacker(p.x - (back + 1) * dx, p.y - (back + 1) * dy)) back++;
      let ahead = 0;
      while (isAttacker(p.x + (ahead + 1) * dx, p.y + (ahead + 1) * dy)) {
        ahead++;
      }
      if (back + ahead + 1 < 5) return [];
      return [
        {
          from: { x: p.x - back * dx, y: p.y - back * dy },
          to: { x: p.x + ahead * dx, y: p.y + ahead * dy },
        },
      ];
    });

  switch (end.kind) {
    case "unknown": {
      // The path's last move, the attacker's, makes the five.
      const last = path.at(-1);
      return last && path.length % 2 === 1 ? fivesAt(last) : [];
    }
    case "forbidden":
      return fivesAt(end.point);
    case "fours": {
      const { first, second } = end;
      for (const [dx, dy] of LINE_DIRECTIONS) {
        for (const sign of [1, -1]) {
          const ux = dx * sign;
          const uy = dy * sign;
          if (second.x - first.x !== 5 * ux || second.y - first.y !== 5 * uy) {
            continue;
          }
          const inner = [1, 2, 3, 4].map((k) => ({
            x: first.x + k * ux,
            y: first.y + k * uy,
          }));
          if (inner.every((q) => isAttacker(q.x, q.y))) {
            return [{ from: first, to: second }];
          }
        }
      }
      return [...fivesAt(first), ...fivesAt(second)];
    }
  }
}
