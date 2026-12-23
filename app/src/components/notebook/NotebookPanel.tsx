import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  CornerLeftUp,
  FileX,
  FolderOpen,
  GitBranch,
  GitMerge,
  Goal,
  MessageSquareText,
  RotateCcw,
  Save,
  Trash2,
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
  parsePoint,
  positionKey,
  turnAt,
  type NotebookData,
  type NotebookGame,
  type NotebookMate,
  type NotebookPoint,
  type NotebookPosition,
} from "@/lib/notebook";
import {
  hasMoves,
  hasNotesFrom,
  startsWithMoves,
  treeRows,
} from "@/lib/variations";
import { cn } from "@/lib/utils";

export interface NotebookPanelProps {
  /** The moves that lead to the board's position. */
  moves: PointDto[];
  /** The line the board is on: `moves` and those the arrows go on to. */
  line: PointDto[];
  data: NotebookData;
  onChangeGame: (game: NotebookGame) => void;
  onChangeComment: (moves: PointDto[], comment: string) => void;
  /** Shows a mate kept for a position of the game in the Mate tab. */
  onShowMate: (line: MateLine) => void;
  onSelectMoves: (moves: PointDto[]) => void;
  /** Makes the line through the position of `moves` the game's. */
  onSetMainLine: (moves: PointDto[]) => void;
  /** Deletes the last of `moves` and what follows it. */
  onDeleteMoves: (moves: PointDto[]) => void;
  /** Adds `line`, from the position of `moves`, as a variation. */
  onAddVariation: (moves: PointDto[], line: PointDto[]) => void;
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
 * the position after it, with the variations under the moves they are played
 * instead of. */
export function NotebookPanel({
  moves,
  line,
  data,
  onChangeGame,
  onChangeComment,
  onShowMate,
  onSelectMoves,
  onSetMainLine,
  onDeleteMoves,
  onAddVariation,
  file,
  changed,
  canSave,
  onClose,
  onReset,
  onOpenFile,
  onSaveFile,
}: NotebookPanelProps) {
  const currentKey = positionKey(moves);
  /** The position whose row is open: one at a time, the board's once the
   * board moves to another. */
  const [openKey, setOpenKey] = useState<string | null>(currentKey);
  useEffect(() => setOpenKey(currentKey), [currentKey]);
  const rows = useMemo(() => treeRows(data, line), [data, line]);
  const top = rows[0];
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
        {top.moves.length > 0 && (
          <button
            type="button"
            className="flex w-fit cursor-pointer items-center gap-1.5 rounded-md text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            onClick={() => onSelectMoves(top.moves.slice(0, -1))}
          >
            <CornerLeftUp className="size-3" />
            Back to where this variation starts
          </button>
        )}
        {rows.map(({ moves: at, depth, main, folded }) => {
          const key = positionKey(at);
          const i = at.length;
          const move = at.at(-1);
          const label = move ? `${i}. ${pointToNotation(move)}` : "Start position";
          const player = move ? turnAt(i - 1) : null;
          const position = data.positions[key];
          const latest = latestAnalysis(position);
          const evaluation = (latest && blackEvaluation(latest, i)) ?? "—";
          const indent = { marginLeft: `${depth * 1.25}rem` };
          if (folded) {
            return (
              <FoldedVariation
                key={key}
                label={label}
                player={player}
                evaluation={evaluation}
                length={folded.length}
                commented={folded.commented}
                style={indent}
                onSelect={() => onSelectMoves(at)}
              />
            );
          }
          return (
            <div key={key} style={indent} className="min-w-0">
              <NotebookRow
                ply={i}
                label={label}
                player={player}
                variation={!main}
                evaluation={evaluation}
                current={key === currentKey}
                ahead={!startsWithMoves(moves, at)}
                open={openKey === key}
                onOpenChange={(open) =>
                  setOpenKey((prev) =>
                    open ? key : prev === key ? null : prev,
                  )
                }
                onSelect={() => onSelectMoves(at)}
                position={position}
                onChangeComment={(comment) => onChangeComment(at, comment)}
                onShowMate={(mate) => onShowMate(mateLineOf(at, mate))}
                hasLine={(l) => hasMoves(data, [...at, ...l.map(parsePoint)])}
                onAddLine={(l) => onAddVariation(at, l.map(parsePoint))}
                actions={
                  openKey === key &&
                  i > 0 && (
                    <div className="flex items-center gap-1.5">
                      {!main && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onSetMainLine(at)}
                        >
                          <GitMerge />
                          Make main line
                        </Button>
                      )}
                      <ConfirmButton
                        icon={<Trash2 />}
                        size="icon-sm"
                        label="Delete"
                        tooltip="Delete this move and those after it"
                        title="Delete the moves from here?"
                        description="This move, every move and variation after it, and their comments, engine results and mates are deleted."
                        asks={hasNotesFrom(data, at)}
                        onConfirm={() => onDeleteMoves(at)}
                      />
                    </div>
                  )
                }
              />
            </div>
          );
        })}
      </Trace>
    </div>
  );
}

/** A variation the board is not on, as its first move: a click shows it. */
function FoldedVariation({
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
      className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md text-left text-sm text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={onSelect}
    >
      <GitBranch className="size-3.5 shrink-0" aria-label="Variation" />
      {player && <Stone color={player} />}
      <span className="shrink-0">{label}</span>
      <span className="shrink-0 text-xs opacity-70">
        {length} {length === 1 ? "move" : "moves"}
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
  onShowMate: (mate: NotebookMate) => void;
  hasLine: (line: NotebookPoint[]) => boolean;
  onAddLine: (line: NotebookPoint[]) => void;
  actions: ReactNode;
}

function NotebookRow({
  ply,
  label,
  player,
  variation,
  evaluation,
  current,
  ahead,
  open,
  onOpenChange,
  onSelect,
  position,
  onChangeComment,
  onShowMate,
  hasLine,
  onAddLine,
  actions,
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
              {variation && (
                <GitBranch
                  aria-label="Variation"
                  className="size-3 shrink-0 opacity-70"
                />
              )}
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
          hasLine={hasLine}
          onAddLine={onAddLine}
          actions={actions}
        />
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
