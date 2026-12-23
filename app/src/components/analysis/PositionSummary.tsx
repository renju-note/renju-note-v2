import { SearchStats } from "@/components/analysis/SearchStats";
import { Stone } from "@/components/database/Stone";
import {
  formatValueBare,
  pointToNotation,
  summaryStats,
  type AnalysisState,
} from "@/engine/types";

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
      {best !== null && (
        <span
          className="flex items-center gap-1 text-muted-foreground"
          title="Best move"
        >
          <CircleStarIcon />
          <span className="sr-only">Best move</span>
          {pointToNotation(best)}
        </span>
      )}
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

/** lucide's `circle-star` icon (ISC), newer than the lucide-react in use. */
function CircleStarIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <path d="M11.051 7.616a1 1 0 0 1 1.909.024l.737 1.452a1 1 0 0 0 .737.535l1.634.256a1 1 0 0 1 .588 1.806l-1.172 1.168a1 1 0 0 0-.282.866l.259 1.613a1 1 0 0 1-1.541 1.134l-1.465-.75a1 1 0 0 0-.912 0l-1.465.75a1 1 0 0 1-1.539-1.133l.258-1.613a1 1 0 0 0-.282-.867l-1.156-1.152a1 1 0 0 1 .572-1.822l1.633-.256a1 1 0 0 0 .737-.535z" />
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}
