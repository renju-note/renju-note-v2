import type { OutcomeDto, PlayerDto, PointDto } from "@/engine/types";
import {
  blackWinRate,
  parsePoint,
  turnAt,
  type NotebookAnalysis,
  type NotebookData,
  type NotebookPoint,
} from "@/lib/notebook";

/** What a whole game's analyses tell of it: Black's win rate after each move,
 * and what each move cost the player who played it. It is read from the
 * notebook's results alone, whichever searches they are from. */

export type EngineId = NotebookAnalysis["engine"];

/** How bad a move is: `?` and `??`. */
export type MoveGrade = "mistake" | "blunder";

export const GRADE_SYMBOLS: Record<MoveGrade, string> = {
  mistake: "?",
  blunder: "??",
};

/** The win rate a move of each grade loses at least. */
export const GRADE_LOSSES: Record<MoveGrade, number> = {
  mistake: 0.15,
  blunder: 0.3,
};

/** A mate left unplayed is a mistake when it costs this much; for less, the
 * position is still won in another way. */
const MISSED_MATE_LOSS = 0.05;

/** The first move graded. The opening rules have the players offer and swap
 * the moves before it: they look for a balance, not for the best move. */
export const FIRST_GRADED_PLY = 6;

export interface ReviewedPosition {
  /** The moves played to reach it. */
  ply: number;
  /** Black's win rate, 0 to 1; `null` when it is not known. */
  blackRate: number | null;
  /** What the move that leads here did; `null` when that is not known. */
  move: ReviewedMove | null;
}

export interface ReviewedMove {
  player: PlayerDto;
  /** The win rate the move cost its player, 0 for none. */
  loss: number;
  grade: MoveGrade | null;
  /** The engine's move instead, when it is another. */
  best: NotebookPoint | null;
  /** The plies of the mate the player had and did not play. */
  missedMate: number | null;
}

export function sameEngine(a: EngineId, b: EngineId): boolean {
  return a.name === b.name && a.version === b.version;
}

function movesKeyAt(data: NotebookData, ply: number): string {
  return data.moves.slice(0, ply).join(",");
}

/** The result of `engine` for the game's position after `ply` moves. */
function analysisAt(
  data: NotebookData,
  ply: number,
  engine: EngineId,
): NotebookAnalysis | undefined {
  return data.positions[movesKeyAt(data, ply)]?.analyses?.find((a) =>
    sameEngine(a.engine, engine),
  );
}

/** The engine with results for the most positions of the game; of those with
 * as many, the one that gave the latest. */
export function mainEngine(data: NotebookData): EngineId | null {
  const counts = new Map<
    string,
    { engine: EngineId; count: number; last: string }
  >();
  for (let ply = 0; ply <= data.moves.length; ply++) {
    for (const a of data.positions[movesKeyAt(data, ply)]?.analyses ?? []) {
      const key = JSON.stringify([a.engine.name, a.engine.version]);
      const old = counts.get(key);
      const at = a.analyzedAt ?? "";
      counts.set(key, {
        engine: a.engine,
        count: (old?.count ?? 0) + 1,
        last: old && old.last > at ? old.last : at,
      });
    }
  }
  const [first] = [...counts.values()].sort(
    (a, b) => b.count - a.count || (a.last < b.last ? 1 : -1),
  );
  return first?.engine ?? null;
}

/**
 * The game's positions, the start first, as one engine sees them: values of
 * different engines do not compare. `outcome` is the game's on the board
 * after its last move.
 */
export function reviewGame(
  data: NotebookData,
  engine: EngineId | null,
  outcome: OutcomeDto | null,
): ReviewedPosition[] {
  const { moves } = data;
  const results = Array.from({ length: moves.length + 1 }, (_, ply) =>
    engine ? analysisAt(data, ply, engine) : undefined,
  );
  const rates = results.map((a, ply) => {
    if (ply === moves.length && outcome) {
      if (outcome.kind === "draw") return 0.5;
      return outcome.winner === "black" ? 1 : 0;
    }
    return a ? blackWinRate(a, ply) : null;
  });
  // An only move (the block of a four) comes without a value: played, the
  // position is worth what the next one is.
  for (let ply = moves.length - 1; ply >= 0; ply--) {
    if (results[ply]?.best === moves[ply]) rates[ply] ??= rates[ply + 1];
  }
  return rates.map((blackRate, ply) => ({
    ply,
    blackRate,
    move: ply === 0 ? null : reviewMove(moves, results, rates, ply),
  }));
}

/** What the `ply`th move did. */
function reviewMove(
  moves: NotebookPoint[],
  results: (NotebookAnalysis | undefined)[],
  rates: (number | null)[],
  ply: number,
): ReviewedMove | null {
  const player = turnAt(ply - 1);
  const before = results[ply - 1];
  const after = rates[ply];
  if (!before || after === null) return null;
  // The engine's own move: a change of value is what the search saw later.
  if (before.best === moves[ply - 1]) {
    return { player, loss: 0, grade: null, best: null, missedMate: null };
  }
  // An only move not played: worth what the position before the threat was.
  const from = rates[ply - 1] ?? (ply >= 2 ? rates[ply - 2] : null);
  if (from === null) return null;
  const loss = Math.max(0, player === "black" ? from - after : after - from);
  const mated = results[ply]?.mateIn;
  const missedMate =
    before.mateIn !== undefined &&
    before.mateIn > 0 &&
    loss > 0 &&
    !(mated !== undefined && mated < 0)
      ? before.mateIn
      : null;
  return {
    player,
    loss,
    grade: ply < FIRST_GRADED_PLY ? null : gradeOf(loss, missedMate !== null),
    best: before.best ?? null,
    missedMate,
  };
}

function gradeOf(loss: number, missedMate: boolean): MoveGrade | null {
  if (loss >= GRADE_LOSSES.blunder) return "blunder";
  if (loss >= GRADE_LOSSES.mistake) return "mistake";
  return missedMate && loss >= MISSED_MATE_LOSS ? "mistake" : null;
}

/** The mistakes and blunders of each colour. */
export function countGrades(
  positions: ReviewedPosition[],
): Record<PlayerDto, Record<MoveGrade, number>> {
  const counts = {
    black: { mistake: 0, blunder: 0 },
    white: { mistake: 0, blunder: 0 },
  };
  for (const { move } of positions) {
    if (move?.grade) counts[move.player][move.grade] += 1;
  }
  return counts;
}

/** A search of every position of the game. */
export interface ReviewPlan {
  timeMs: number;
  /** The engine that searches, once it has given its name: what the notebook
   * has of it already is not searched again. */
  engine: EngineId | null;
  /** The positions searched, by their moves joined with commas. */
  done: ReadonlySet<string>;
}

/** How many positions a review of the game has: all but the empty board and
 * the one the game ended in. */
export function reviewLength(moves: number, ended: boolean): number {
  return ended ? moves - 1 : moves;
}

/** The positions `plan` still has to search, in the game's order. */
export function pendingPositions(
  data: NotebookData,
  plan: ReviewPlan,
  ended: boolean,
): PointDto[][] {
  const pending: PointDto[][] = [];
  for (let ply = 1; ply <= reviewLength(data.moves.length, ended); ply++) {
    if (plan.done.has(movesKeyAt(data, ply))) continue;
    const kept = plan.engine && analysisAt(data, ply, plan.engine);
    if (kept && isEnough(kept, plan.timeMs)) continue;
    pending.push(data.moves.slice(0, ply).map(parsePoint));
  }
  return pending;
}

/** Whether `a` is as good as a new search of `timeMs`: it found a mate or an
 * only move, which comes without a value, or took most of that time. A search
 * may end a little before its time. */
function isEnough(a: NotebookAnalysis, timeMs: number): boolean {
  return (
    a.mateIn !== undefined ||
    a.winRate === undefined ||
    a.elapsedMs >= timeMs / 2
  );
}
