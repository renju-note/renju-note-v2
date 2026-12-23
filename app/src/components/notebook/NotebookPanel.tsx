import { useEffect, useState } from "react";
import {
  FileX,
  FolderOpen,
  Goal,
  MessageSquareText,
  RotateCcw,
  Save,
} from "lucide-react";
import { GameInfo } from "@/components/notebook/GameInfo";
import { PositionNotes } from "@/components/notebook/PositionNotes";
import { ConfirmButton } from "@/components/notebook/ConfirmButton";
import { Stone } from "@/components/database/Stone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  pointToNotation,
  type MateLine,
  type PlayerDto,
  type PointDto,
} from "@/engine/types";
import {
  blackEvaluation,
  latestAnalysis,
  mateLineOf,
  positionKey,
  type NotebookData,
  type NotebookGame,
  type NotebookMate,
  type NotebookPosition,
} from "@/lib/notebook";
import { cn } from "@/lib/utils";

export interface NotebookPanelProps {
  /** Every move of the game, including those after the current ply. */
  allMoves: PointDto[];
  ply: number;
  data: NotebookData;
  onChangeGame: (game: NotebookGame) => void;
  onChangeComment: (moves: PointDto[], comment: string) => void;
  /** Shows a mate kept for a position of the game in the Mate tab. */
  onShowMate: (line: MateLine) => void;
  onSelectPly: (ply: number) => void;
  /** The game's file, as a path or a name; null for a game from no file. */
  file: string | null;
  /** The notebook has changed since it was opened, saved or reset. */
  changed: boolean;
  canSave: boolean;
  /** Closes the file and clears the moves and all that is noted of them. */
  onClose: () => void;
  /** Goes back to the notebook as recorded in its file. */
  onReset: () => void;
  /** Opens a game file. */
  onOpenFile: () => void;
  /** Saves the notebook to a file. */
  onSaveFile: () => void;
}

/** The Notebook tab: the game's file in one row, the game's metadata, then
 * the start position and one line per move, opened for what is known about
 * the position after it. */
export function NotebookPanel({
  allMoves,
  ply,
  data,
  onChangeGame,
  onChangeComment,
  onShowMate,
  onSelectPly,
  file,
  changed,
  canSave,
  onClose,
  onReset,
  onOpenFile,
  onSaveFile,
}: NotebookPanelProps) {
  /** The ply whose line is open: one at a time, the board's position's once
   * the board moves to another. */
  const [openPly, setOpenPly] = useState<number | null>(ply);
  useEffect(() => setOpenPly(ply), [ply]);
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <ConfirmButton
          icon={<FileX />}
          label={file !== null ? "Close" : "Clear"}
          tooltip={
            file !== null
              ? "Close the file and clear the board"
              : "Clear the board"
          }
          title={file !== null ? "Close the file?" : "Clear the board?"}
          description={
            file === null || changed
              ? "The moves and their notes are cleared. What is not saved is lost."
              : "The moves and their notes are cleared. The file stays as it is."
          }
          disabled={file === null && !canSave}
          onConfirm={onClose}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Open"
              onClick={onOpenFile}
            >
              <FolderOpen />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open a notebook or a game record</TooltipContent>
        </Tooltip>
        <Input
          readOnly
          value={file ?? ""}
          placeholder="No file"
          title={file ?? undefined}
          aria-label="The game's file"
          // Focused, a thicker border as the Database tab's search box: a
          // ring would be cut off at the tab's edge. The padding gives way.
          className="min-w-0 flex-1 text-muted-foreground focus-visible:border-2 focus-visible:px-[11px] focus-visible:py-[3px] focus-visible:ring-0"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            {/* A span keeps the tooltip while the button is disabled. */}
            <span className="flex">
              <Button
                variant="outline"
                size="icon"
                aria-label="Save"
                disabled={!canSave}
                onClick={onSaveFile}
              >
                <Save />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {file === null ? "Save the notebook to a file" : "Save the notebook"}
          </TooltipContent>
        </Tooltip>
        <ConfirmButton
          icon={<RotateCcw />}
          label="Reset"
          tooltip="Back to the game as saved in its file"
          title="Go back to the saved game?"
          description="The changes since the file was opened or saved are discarded."
          disabled={file === null || !changed}
          onConfirm={onReset}
        />
      </div>
      <GameInfo
        game={data.rest.game}
        onChange={onChangeGame}
        open={infoOpen}
        onOpenChange={setInfoOpen}
      />
      <Trace className="rounded-md border p-3">
        {Array.from({ length: allMoves.length + 1 }, (_, i) => {
          const move = i > 0 ? allMoves[i - 1] : null;
          const moves = allMoves.slice(0, i);
          const position = data.positions[positionKey(moves)];
          const latest = latestAnalysis(position);
          return (
            <NotebookRow
              key={i}
              ply={i}
              label={move ? `${i}. ${pointToNotation(move)}` : "Start position"}
              player={move ? (i % 2 === 1 ? "black" : "white") : null}
              evaluation={(latest && blackEvaluation(latest, i)) ?? "—"}
              current={i === ply}
              ahead={i > ply}
              open={openPly === i}
              onOpenChange={(open) =>
                setOpenPly((prev) => (open ? i : prev === i ? null : prev))
              }
              onSelect={() => onSelectPly(i)}
              position={position}
              onChangeComment={(comment) => onChangeComment(moves, comment)}
              onShowMate={(mate) => onShowMate(mateLineOf(moves, mate))}
            />
          );
        })}
      </Trace>
    </div>
  );
}

interface NotebookRowProps {
  ply: number;
  label: string;
  /** Who played the move; null for the start position. */
  player: PlayerDto | null;
  /** The evaluation for Black of the position after the move. */
  evaluation: string;
  current: boolean;
  /** After the current ply: a move that can be redone. */
  ahead: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
  position: NotebookPosition | undefined;
  onChangeComment: (comment: string) => void;
  onShowMate: (mate: NotebookMate) => void;
}

function NotebookRow({
  ply,
  label,
  player,
  evaluation,
  current,
  ahead,
  open,
  onOpenChange,
  onSelect,
  position,
  onChangeComment,
  onShowMate,
}: NotebookRowProps) {
  return (
    <TraceCollapsible open={open} onOpenChange={onOpenChange}>
      <TraceCollapsibleTrigger
        className="w-full"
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
              <span className="shrink-0">{label}</span>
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
          onShowMate={onShowMate}
        />
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
