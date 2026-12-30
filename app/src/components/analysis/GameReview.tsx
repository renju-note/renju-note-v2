import { ChartLine, Square } from "lucide-react";
import type { ReviewState } from "@/app/useReview";
import { REVIEW_TIMES } from "@/app/useReview";
import { STOP_CLASS } from "@/components/common/button-styles";
import { Stone } from "@/components/common/Stone";
import { TooltipButton } from "@/components/common/TooltipButton";
import { ReviewGraph } from "@/components/analysis/ReviewGraph";
import { Segmented } from "@/components/ui/segmented";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatWinRate } from "@/lib/evaluation";
import type { NotebookPoint } from "@/lib/notebook";
import { colorName } from "@/lib/points";
import { countOf } from "@/lib/format";
import {
  countGrades,
  GRADE_SYMBOLS,
  type MoveGrade,
  type ReviewedPosition,
} from "@/lib/review";
import { cn } from "@/lib/utils";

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
 * some are known, the graph of the evaluation and the mistakes, each
 * colour's count and one by one. */
export function GameReview({
  review,
  moves,
  ply,
  onSelectPly,
}: {
  review: ReviewState;
  /** The game's moves. */
  moves: NotebookPoint[];
  /** The board's place in the game; `null` off its moves. */
  ply: number | null;
  onSelectPly: (ply: number) => void;
}) {
  const { positions, progress, timeMs, total } = review;
  const known = positions.filter((p) => p.blackRate !== null).length;
  const counts = countGrades(positions);
  if (moves.length === 0) {
    return (
      <p className="py-2 text-sm text-muted-foreground">
        No moves to analyse: play or open a game.
      </p>
    );
  }
  return (
    <section aria-label="Game review" className="flex flex-col gap-3">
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
      {known > 1 && (
        <MistakesTable
          positions={positions}
          moves={moves}
          ply={ply}
          onSelectPly={onSelectPly}
        />
      )}
    </section>
  );
}

const GRADE_CLASS: Record<MoveGrade, string> = {
  mistake: "text-amber-600 dark:text-amber-400",
  blunder: "text-destructive",
};

/** The mistakes and blunders in the game's order; a row shows the position
 * after its move. */
function MistakesTable({
  positions,
  moves,
  ply,
  onSelectPly,
}: {
  positions: ReviewedPosition[];
  moves: NotebookPoint[];
  ply: number | null;
  onSelectPly: (ply: number) => void;
}) {
  const rows = positions.flatMap(({ ply: at, move }) =>
    move?.grade ? [{ at, move, grade: move.grade }] : [],
  );
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No mistakes found</p>;
  }
  return (
    <div className="rounded-md border">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-[32%]">Mistake</TableHead>
            <TableHead className="w-[20%] text-right">Loss</TableHead>
            <TableHead className="w-[18%]">Best</TableHead>
            <TableHead>Missed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ at, move, grade }) => (
            <TableRow
              key={at}
              className={cn(
                "cursor-pointer tabular-nums",
                at === ply && "bg-muted/50",
              )}
              aria-current={at === ply ? "step" : undefined}
              onClick={() => onSelectPly(at)}
            >
              <TableCell className="font-medium">
                <span className="flex items-center gap-1.5">
                  <Stone color={move.player} />
                  {at}. {moves[at - 1]}
                  <span
                    title={grade === "blunder" ? "Blunder" : "Mistake"}
                    className={cn("font-bold", GRADE_CLASS[grade])}
                  >
                    {GRADE_SYMBOLS[grade]}
                  </span>
                </span>
              </TableCell>
              <TableCell className="text-right">
                −{formatWinRate(move.loss, false)}%
              </TableCell>
              <TableCell>{move.best ?? "—"}</TableCell>
              <TableCell className="text-muted-foreground">
                {move.missedMate !== null && `mate in ${move.missedMate}`}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
