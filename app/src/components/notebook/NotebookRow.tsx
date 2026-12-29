import type { CSSProperties, ReactNode } from "react";
import { GitBranch, Goal, MessageSquareText } from "lucide-react";
import { Stone } from "@/components/common/Stone";
import { PositionNotes } from "@/components/notebook/PositionNotes";
import { moveVerdict } from "@/components/notebook/ReviewGraph";
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import type { PlayerDto } from "@/engine/types";
import { countOf } from "@/lib/format";
import type {
  NotebookMate,
  NotebookPoint,
  NotebookPosition,
} from "@/lib/notebook";
import { GRADE_SYMBOLS, type ReviewedMove } from "@/lib/review";
import { cn } from "@/lib/utils";

/** A variation the board is not on, as its first move: a click shows it. */
export function FoldedVariation({
  label,
  player,
  evaluation,
  length,
  commented,
  style,
  onSelect,
}: {
  label: string;
  player: PlayerDto | null;
  evaluation: string;
  length: number;
  commented: boolean;
  style: CSSProperties;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      style={style}
      className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md text-left pointer-coarse:py-1.5 text-sm text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={onSelect}
    >
      <GitBranch className="size-3.5 shrink-0" aria-label="Variation" />
      {player && <Stone color={player} />}
      <span className="shrink-0">{label}</span>
      <span className="shrink-0 text-xs opacity-70">
        {countOf(length, "move")}
      </span>
      {commented && (
        <MessageSquareText
          aria-label="With comments"
          className="size-3 shrink-0 opacity-70"
        />
      )}
      {/* In line with the open rows', which have an arrow at the end. */}
      <span className="ml-auto pr-5">{evaluation}</span>
    </button>
  );
}

interface NotebookRowProps {
  ply: number;
  label: string;
  /** Who played the move; null for the start position. */
  player: PlayerDto | null;
  /** The move is on a variation. */
  variation: boolean;
  /** What the game's review says of the move. */
  review: ReviewedMove | null;
  /** The evaluation for Black of the position after the move. */
  evaluation: string;
  current: boolean;
  /** Not among the moves that lead to the board's position. */
  ahead: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
  position: NotebookPosition | undefined;
  onChangeComment: (comment: string) => void;
  onAnalyze: () => void;
  onShowMate: (mate: NotebookMate) => void;
  hasLine: (line: NotebookPoint[]) => boolean;
  onAddLine: (line: NotebookPoint[]) => void;
  actions: ReactNode;
}

/** A move of the list, or the start position: opened, what is known about
 * the position after it. */
export function NotebookRow({
  ply,
  label,
  player,
  variation,
  review,
  evaluation,
  current,
  ahead,
  open,
  onOpenChange,
  onSelect,
  position,
  onChangeComment,
  onAnalyze,
  onShowMate,
  hasLine,
  onAddLine,
  actions,
}: NotebookRowProps) {
  return (
    <TraceCollapsible open={open} onOpenChange={onOpenChange}>
      <TraceCollapsibleTrigger
        className="w-full pointer-coarse:py-1.5"
        aria-current={current ? "step" : undefined}
        onClick={onSelect}
      >
        <TraceLine
          status={ahead ? "pending" : undefined}
          className={cn("w-full", current && "font-medium text-foreground")}
        >
          <TraceIcon>
            {player ? (
              <Stone color={player} />
            ) : (
              <span className="size-3 rounded-full border border-dashed border-foreground/50" />
            )}
          </TraceIcon>
          <TraceTitle className="flex flex-1 items-center justify-between gap-4">
            <span className="flex min-w-0 items-center gap-2 tabular-nums">
              {variation && (
                <GitBranch
                  aria-label="Variation"
                  className="size-3 shrink-0 opacity-70"
                />
              )}
              <span className="shrink-0">{label}</span>
              {review?.grade && (
                <span
                  title={review.grade === "blunder" ? "Blunder" : "Mistake"}
                  className="flex min-w-0 items-center gap-1 text-xs"
                >
                  <span
                    className={cn(
                      "font-bold",
                      review.grade === "blunder"
                        ? "text-destructive"
                        : "text-amber-600 dark:text-amber-400",
                    )}
                  >
                    {GRADE_SYMBOLS[review.grade]}
                  </span>
                  <span className="truncate">{moveVerdict(review)}</span>
                </span>
              )}
              {position?.comment && (
                <span className="flex min-w-0 items-center gap-1 text-xs opacity-70">
                  <MessageSquareText className="size-3 shrink-0" />
                  <span className="truncate">{position.comment}</span>
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
              {(position?.mates?.length ?? 0) > 0 && (
                <Goal aria-label="Mate found" className="size-3 shrink-0" />
              )}
              {evaluation}
            </span>
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <PositionNotes
          ply={ply}
          position={position}
          onChangeComment={onChangeComment}
          onAnalyze={onAnalyze}
          onShowMate={onShowMate}
          hasLine={hasLine}
          onAddLine={onAddLine}
          actions={actions}
        />
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
