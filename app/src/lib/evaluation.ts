import type { AnalysisState } from "@/lib/analyses";
import type {
  MateEndDto,
  PointDto,
  RootAnalysisDto,
  RootMoveDto,
  SearchResultDto,
} from "@/engine/types";

export const MATE_SCORE = 30_000;

export const MATE_BOUND = 29_000;

/**
 * The win rate of a search's result for the side to move. A mate found at
 * the root comes without a value: it counts as a certain win (1), and a
 * mate threat with no defence as a certain loss (0).
 */
export function resultWinRate(
  result: SearchResultDto,
  root: RootAnalysisDto | undefined,
): number | null {
  if (result.winRate !== null) return result.winRate;
  if (result.value !== null) {
    if (result.value >= MATE_BOUND) return 1;
    if (result.value <= -MATE_BOUND) return 0;
  }
  if (root?.mate.status === "found") return 1;
  if (root?.threat.status === "found" && root.defences.length === 0) return 0;
  return null;
}

/** A mate's distance in plies, signed for the side to move: `n` for a mate
 * in `n`, `-n` for mated in `n`; `null` for a value that is not a mate. */
export function mateDistance(v: number): number | null {
  if (v >= MATE_BOUND) return MATE_SCORE - v;
  if (v <= -MATE_BOUND) return -(MATE_SCORE + v);
  return null;
}

/** The plies to the five of a mate quintet found: a line that ends on two
 * fours or a four whose block is forbidden leaves the block and the five to
 * play; one with no such end ends on the five itself. */
function matePlies(path: PointDto[], end: MateEndDto): number {
  return path.length + (end.kind === "unknown" ? 0 : 2);
}

/**
 * The mate distance of a search's result (see `mateDistance`). A mate found
 * at the root comes without a value: the root's mate, or a mate threat with
 * no defence, one ply after the side to move's move.
 */
export function resultMateDistance(
  result: SearchResultDto,
  root: RootAnalysisDto | undefined,
): number | null {
  if (result.value !== null) return mateDistance(result.value);
  if (root?.mate.status === "found") {
    return matePlies(root.mate.path, root.mate.end);
  }
  if (root?.threat.status === "found" && root.defences.length === 0) {
    return -(matePlies(root.threat.path, root.threat.end) + 1);
  }
  return null;
}

/** A mate distance for a mark: `+M3` to win, `-M2` to lose, `M0` for a
 * five on the board. */
export function formatMateDistance(n: number): string {
  if (n === 0) return "M0";
  return n > 0 ? `+M${n}` : `-M${-n}`;
}

export function formatValueBare(v: number): string {
  if (v >= MATE_BOUND) {
    return `mate in ${MATE_SCORE - v}`;
  }
  if (v <= -MATE_BOUND) {
    return `mated in ${MATE_SCORE + v}`;
  }
  return v >= 0 ? `+${v}` : `${v}`;
}

export function formatMoveValue(v: number, upperBound: boolean): string {
  const bare = formatValueBare(v);
  return upperBound ? `≤ ${bare}` : bare;
}

/** A win rate in percent, one decimal; `≤` for an upper bound. */
export function formatWinRate(rate: number, upperBound: boolean): string {
  const bare = (rate * 100).toFixed(1);
  return upperBound ? `≤${bare}` : bare;
}

/** The figures of `a`'s latest search: all its nodes, those of them the
 * mate solver read, and its time. `null` before any. */
export function summaryStats(
  a: AnalysisState | undefined,
): { nodes: number; mateNodes: number; elapsedMs: number } | null {
  if (!a) return null;
  const latest = a.done ?? a.iterations[a.iterations.length - 1];
  if (latest) {
    // `nodes` is the sum of the split, or all of it when the engine does
    // not say how it splits (an external engine's progress).
    const r = latest.result;
    return {
      nodes: r.nodes,
      mateNodes: r.split.mate,
      elapsedMs: latest.elapsedMs,
    };
  }
  if (a.root) {
    const n = a.root.analysis.nodes;
    return { nodes: n, mateNodes: n, elapsedMs: a.root.elapsedMs };
  }
  return null;
}

/** Nodes per second, rounded. */
export function nodesPerSecond(nodes: number, elapsedMs: number): number {
  return elapsedMs > 0 ? Math.round((nodes * 1000) / elapsedMs) : 0;
}

/** Whether there are root moves and every one of them is mated. */
export function allMated(moves: RootMoveDto[]): boolean {
  return moves.length > 0 && moves.every((m) => m.value <= -MATE_BOUND);
}

/**
 * Which root moves the eval overlay draws as bare dots, and the candidate
 * table leaves out: with `multipv`, a move with at most half the best win
 * rate among the moves with at least a twentieth of the most nodes; without,
 * one with at most a twentieth of the most nodes; none when every move is
 * mated.
 */
export function dotMoveFn(
  moves: RootMoveDto[],
  multipv: boolean,
): (m: RootMoveDto) => boolean {
  // When every move is mated, none is better than another: all are shown.
  if (allMated(moves)) return () => false;
  const mostNodes = moves.reduce((acc, m) => Math.max(acc, m.nodes), 0);
  if (multipv) {
    const bestRate = moves
      .filter((m) => m.nodes * 20 >= mostNodes)
      .reduce((acc, m) => Math.max(acc, m.winRate), 0);
    return (m) => m.winRate <= bestRate / 2;
  }
  return (m) => m.nodes * 20 <= mostNodes;
}

/** The candidate table's order: by win rate with `multipv`, else by nodes. */
export function compareRootMoves(
  multipv: boolean,
): (a: RootMoveDto, b: RootMoveDto) => number {
  return multipv
    ? (a, b) => b.winRate - a.winRate || b.nodes - a.nodes
    : (a, b) => b.nodes - a.nodes || b.winRate - a.winRate;
}
