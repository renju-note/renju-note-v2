import { ChartPie, Crown, GitBranchPlus, Replace, X } from "lucide-react";
import { IconToggle, TooltipButton } from "@/components/common/TooltipButton";
import type { DatabaseGameDto, PointDto } from "@/engine/types";
import { countOf, resultText } from "@/lib/format";
import { pointToNotation } from "@/lib/points";

/** Top move: plays the next move played most in the board's position. */
export function TopMoveButton({
  move,
  onPlay,
}: {
  /** That move, if any. */
  move: PointDto | null;
  onPlay: (move: PointDto) => void;
}) {
  return (
    <TooltipButton
      tooltip={
        move === null
          ? "No next move in the database for this position"
          : `Play the next move played most: ${pointToNotation(move)}`
      }
      className="w-28 max-sm:w-24 max-sm:gap-1"
      disabled={move === null}
      onClick={() => move && onPlay(move)}
    >
      <Crown />
      Top move
    </TooltipButton>
  );
}

/** Whether the moves played next are on the board. */
export function NextMovesToggle({
  shown,
  onChange,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
}) {
  return (
    <IconToggle
      label="Next moves on the board"
      tooltip={
        shown ? "Next moves: on the board" : "Next moves: not on the board"
      }
      pressed={shown}
      onPressedChange={onChange}
    >
      <ChartPie />
    </IconToggle>
  );
}

/** A game found, shown on the board in place of the game's position: its
 * line, in place of the toolbar's upper row. */
export function PreviewLine({
  game,
  onClose,
}: {
  game: DatabaseGameDto;
  onClose: () => void;
}) {
  return (
    <div className="flex h-9 min-w-0 items-center gap-2 rounded-md border bg-muted/40 pr-1 pl-3 text-sm">
      <span className="min-w-0 truncate" title={game.label}>
        {game.label}
      </span>
      <span className="shrink-0 font-medium tabular-nums">
        {resultText(game.row.result)}
      </span>
      <span className="shrink-0 text-muted-foreground tabular-nums">
        {countOf(game.moves.length, "move")}
      </span>
      <div className="ml-auto">
        <TooltipButton
          tooltip="Back to the board (Esc)"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label="Close the game"
          onClick={onClose}
        >
          <X />
        </TooltipButton>
      </div>
    </div>
  );
}

/** What can be done with the game shown on the board. */
export function PreviewActions({
  replaceFirst,
  onReplace,
  onAdd,
}: {
  /** Whether Replace is the main button rather than Add as variation: the
   * notebook has no game info of its own. */
  replaceFirst: boolean;
  /** Puts the game shown in place of the notebook's. */
  onReplace: () => void;
  /** Adds the game shown to the notebook's moves as a variation. */
  onAdd: () => void;
}) {
  return (
    // The gap between the two aligns with the board's center.
    <div className="grid grid-cols-2 gap-1">
      <TooltipButton
        tooltip="Open this game in place of the notebook's"
        variant={replaceFirst ? "default" : "outline"}
        className="w-full"
        onClick={onReplace}
      >
        <Replace />
        Replace
      </TooltipButton>
      <TooltipButton
        tooltip="Add this game to the notebook from where it leaves its moves"
        variant={replaceFirst ? "outline" : "default"}
        className="w-full"
        onClick={onAdd}
      >
        <GitBranchPlus />
        Add as variation
      </TooltipButton>
    </div>
  );
}
