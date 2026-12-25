import type {
  EngineReportDto,
  PlayerDto,
  PointDto,
  RootAnalysisDto,
  RootMoveDto,
  SearchResultDto,
} from "@/engine/types";

/** What an engine's latest search has found so far. */
export interface AnalysisState {
  /** The position searched: its `movesKey`. */
  movesKey: string;
  turn: PlayerDto;
  /** The position's move that blocks the opponent's four. */
  fourBlock: PointDto | null;
  engine: string;
  /** Whether the search read several root moves exactly (`multipv` above
   * 1): which moves `dotMoveFn` leaves as dots and how they rank. */
  multipv: boolean;
  root: { analysis: RootAnalysisDto; elapsedMs: number } | null;
  rootMoves: RootMoveDto[];
  iterations: { result: SearchResultDto; elapsedMs: number }[];
  done: { result: SearchResultDto; elapsedMs: number } | null;
}

/** `a` with what `report` tells. */
export function withReport(
  a: AnalysisState,
  report: EngineReportDto,
): AnalysisState {
  switch (report.kind) {
    case "root":
      return {
        ...a,
        root: { analysis: report.analysis, elapsedMs: report.elapsedMs },
      };
    case "rootMoves":
      return { ...a, rootMoves: report.moves };
    case "progress":
      return {
        ...a,
        iterations: [
          ...a.iterations,
          { result: report.result, elapsedMs: report.elapsedMs },
        ],
      };
    case "done":
      return {
        ...a,
        done: { result: report.result, elapsedMs: report.elapsedMs },
      };
    default:
      return a;
  }
}

/**
 * The only move of the position searched, if it has one: the block of the
 * opponent's four, or the engine's only candidate (as when a single move
 * stops the opponent's mate). The engine plays the latter without a search,
 * so it comes without root moves or a value.
 */
export function onlyMove(a: AnalysisState | undefined): PointDto | null {
  if (!a) return null;
  if (a.fourBlock) return a.fourBlock;
  const candidates = a.root?.analysis.candidates ?? [];
  return candidates.length === 1 && a.rootMoves.length === 0
    ? candidates[0].point
    : null;
}

/** The best move so far: the finished search's, or else its latest
 * iteration's. */
export function bestSoFar(a: AnalysisState | undefined) {
  const result = a?.done?.result.best ?? a?.iterations.at(-1)?.result.best;
  return result ?? null;
}
