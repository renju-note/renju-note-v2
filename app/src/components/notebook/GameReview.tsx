import { ChartLine, Square } from "lucide-react";
import type { ReviewState } from "@/app/useReview";
import { REVIEW_TIMES } from "@/app/useReview";
import { STOP_CLASS } from "@/components/common/button-styles";
import { Stone } from "@/components/common/Stone";
import { TooltipButton } from "@/components/common/TooltipButton";
import { ReviewGraph } from "@/components/notebook/ReviewGraph";
import { Segmented } from "@/components/ui/segmented";
import { colorName } from "@/lib/points";
import { countOf } from "@/lib/format";
import { countGrades, GRADE_SYMBOLS } from "@/lib/review";

const TIMES = REVIEW_TIMES.map((ms) => ({
  value: String(ms),
  label: `${ms / 1000}s`,
  hint: `${countOf(ms / 1000, "second")} a position`,
}));

/** `ms` for a reader, such as `about 2 min`. */
function aboutTime(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return seconds < 90
    ? `about ${seconds} s`
    : `about ${Math.round(seconds / 60)} min`;
}

/** The review of the whole game: the search of all its positions, and once
 * some are known, the graph of the evaluation and the mistakes' count. Beside
 * the board it stays in view over the list of moves. */
export function GameReview({
  review,
  ply,
  onSelectPly,
}: {
  review: ReviewState;
  /** The board's place in the game; `null` off its moves. */
  ply: number | null;
  onSelectPly: (ply: number) => void;
}) {
  const { positions, progress, timeMs, total } = review;
  const known = positions.filter((p) => p.blackRate !== null).length;
  const counts = countGrades(positions);
  return (
    <section
      aria-label="Game review"
      className="flex flex-col gap-2 rounded-md border bg-background p-3 landscape:sticky landscape:top-0 landscape:z-10"
    >
      <div className="flex flex-wrap items-center gap-2">
        {progress ? (
          <>
            <TooltipButton
              key="stop"
              tooltip="Stop, keeping what was found"
              variant="outline"
              className={STOP_CLASS}
              onClick={review.stop}
            >
              <Square className="fill-current" />
              Stop
            </TooltipButton>
            <span className="text-sm text-muted-foreground tabular-nums">
              {progress.done} / {progress.total}
            </span>
          </>
        ) : (
          <>
            <TooltipButton
              key="start"
              tooltip={`Analyse every position of the game (${aboutTime(total * timeMs)})`}
              variant="outline"
              onClick={review.start}
            >
              <ChartLine />
              Analyse game
            </TooltipButton>
            <Segmented
              aria-label="Time for each position"
              items={TIMES}
              value={String(timeMs)}
              onValueChange={(v) => review.setTimeMs(Number(v))}
            />
          </>
        )}
        {known > 1 && (
          <div className="ml-auto flex gap-3 text-sm text-muted-foreground tabular-nums">
            {(["black", "white"] as const).map((color) => (
              <span
                key={color}
                className="flex items-center gap-1.5"
                title={`${colorName(color)}: ${countOf(counts[color].mistake, "mistake")}, ${countOf(counts[color].blunder, "blunder")}`}
              >
                <Stone color={color} />
                <span className="sr-only">{colorName(color)}</span>
                <span>
                  {GRADE_SYMBOLS.mistake} {counts[color].mistake}
                </span>
                <span>
                  {GRADE_SYMBOLS.blunder} {counts[color].blunder}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
      {known > 1 && (
        <ReviewGraph
          positions={positions}
          ply={ply}
          onSelectPly={onSelectPly}
        />
      )}
    </section>
  );
}
