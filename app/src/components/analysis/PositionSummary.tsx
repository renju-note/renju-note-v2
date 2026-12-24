import { BestMove } from "@/components/analysis/BestMove";
import { SearchStats } from "@/components/analysis/SearchStats";
import { Stone } from "@/components/common/Stone";
import type { AnalysisState } from "@/lib/analyses";
import { formatValueBare, summaryStats } from "@/lib/evaluation";
import { pointToNotation } from "@/lib/points";

export interface PositionSummaryProps {
  current: AnalysisState | undefined;
}

/** The latest search on the board's position in one line, like the
 * Database tab's count of games: the value for the side to move, then its
 * best move, and at the right the time and nodes. */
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
      {best !== null && <BestMove move={pointToNotation(best)} />}
      {stats !== null && (
        <SearchStats
          elapsedMs={stats.elapsedMs}
          nodes={stats.nodes}
          secondsDigits={1}
          nodesTitle={`total: ${stats.nodes.toLocaleString()}, engine: ${(stats.nodes - stats.mateNodes).toLocaleString()}, mate: ${stats.mateNodes.toLocaleString()}`}
        />
      )}
    </div>
  );
}
