import { Stone } from "@/components/database/Stone";
import {
  formatValueBare,
  nodesPerSecond,
  pointToNotation,
  summaryStats,
  type AnalysisState,
} from "@/engine/types";

export interface PositionSummaryProps {
  current: AnalysisState | undefined;
}

/** The latest search on the board's position in one line, like the
 * Database tab's count of games: the value for the side to move, then its
 * best move, nodes and time. */
export function PositionSummary({ current }: PositionSummaryProps) {
  const latest = current?.done ?? current?.iterations.at(-1);
  const value = latest?.result.value ?? null;
  const best = latest?.result.best ?? null;
  const stats = summaryStats(current);

  return (
    <div className="flex flex-wrap items-center gap-x-3 pl-2 text-sm">
      <span
        className="flex items-center gap-1 font-medium tabular-nums"
        title={current ? `Value for ${current.turn}` : "Value"}
      >
        {current && <Stone color={current.turn} />}
        {value === null ? "—" : formatValueBare(value)}
      </span>
      {best !== null && (
        <span className="text-muted-foreground" title="Best move">
          best {pointToNotation(best)}
        </span>
      )}
      {stats !== null && (
        <>
          <span
            className="text-muted-foreground tabular-nums"
            title={`engine: ${(stats.nodes - stats.mateNodes).toLocaleString()}, mate: ${stats.mateNodes.toLocaleString()}`}
          >
            {stats.nodes.toLocaleString()} nodes
          </span>
          <span className="text-muted-foreground tabular-nums">
            {(stats.elapsedMs / 1000).toFixed(1)} s
          </span>
          <span className="text-muted-foreground tabular-nums">
            {nodesPerSecond(stats.nodes, stats.elapsedMs).toLocaleString()}{" "}
            nodes/s
          </span>
        </>
      )}
    </div>
  );
}
