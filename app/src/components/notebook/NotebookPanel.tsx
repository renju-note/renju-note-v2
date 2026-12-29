import { useEffect, useMemo, useRef, useState } from "react";
import { CornerLeftUp } from "lucide-react";
import type { ReviewState } from "@/app/useReview";
import { FileBar, type FileBarProps } from "@/components/notebook/FileBar";
import { GameInfo } from "@/components/notebook/GameInfo";
import { GameReview } from "@/components/notebook/GameReview";
import { MoveMenu } from "@/components/notebook/MoveMenu";
import {
  FoldedVariation,
  NotebookRow,
} from "@/components/notebook/NotebookRow";
import { Trace } from "@/components/ui/trace";
import type { PointDto } from "@/engine/types";
import type { MateLine } from "@/lib/mate";
import { pointToNotation } from "@/lib/points";
import {
  blackEvaluation,
  latestAnalysis,
  mateLineOf,
  parsePoint,
  positionKey,
  turnAt,
  type NotebookData,
  type NotebookGame,
} from "@/lib/notebook";
import {
  hasMoves,
  hasNotesFrom,
  startsWithMoves,
  treeRows,
} from "@/lib/variations";

export interface NotebookPanelProps extends FileBarProps {
  /** The moves that lead to the board's position. */
  moves: PointDto[];
  /** The line the board is on: `moves` and those the arrows go on to. */
  line: PointDto[];
  data: NotebookData;
  onChangeGame: (game: NotebookGame) => void;
  onChangeComment: (moves: PointDto[], comment: string) => void;
  /** Analyses the position of `moves` in the Engine tab. */
  onAnalyze: (moves: PointDto[]) => void;
  /** Shows a mate kept for a position of the game in the Mate tab. */
  onShowMate: (line: MateLine) => void;
  onSelectMoves: (moves: PointDto[]) => void;
  /** Makes the line through the position of `moves` the game's. */
  onSetMainLine: (moves: PointDto[]) => void;
  /** Deletes the last of `moves` and what follows it. */
  onDeleteMoves: (moves: PointDto[]) => void;
  /** Adds `line`, from the position of `moves`, as a variation. */
  onAddVariation: (moves: PointDto[], line: PointDto[]) => void;
  /** The review of the whole game. */
  review: ReviewState;
}

/** The Notebook tab: the game's file in one row, the game's metadata where
 * it is shown, then the start position and one line per move, opened for
 * what is known about the position after it, with the variations under the
 * moves they are played instead of. */
export function NotebookPanel({
  moves,
  line,
  data,
  onChangeGame,
  onChangeComment,
  onAnalyze,
  onShowMate,
  onSelectMoves,
  onSetMainLine,
  onDeleteMoves,
  onAddVariation,
  review,
  file,
  changed,
  canSave,
  onClose,
  onReset,
  onOpenFile,
  onSaveFile,
  showInfo,
  onToggleInfo,
}: NotebookPanelProps) {
  const currentKey = positionKey(moves);
  /** The position whose row is open: one at a time, the board's once the
   * board moves to another. */
  const [openKey, setOpenKey] = useState<string | null>(currentKey);
  useEffect(() => setOpenKey(currentKey), [currentKey]);
  /** The board's position's row, which is kept in view beside the board: the
   * graph and the arrows go to rows far from the last. In portrait the graph
   * scrolls with the list, and would be lost at each click on it. */
  const currentRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(orientation: landscape)").matches) return;
    currentRow.current?.scrollIntoView({ block: "nearest" });
  }, [currentKey]);
  const rows = useMemo(() => treeRows(data, line), [data, line]);
  const top = rows[0];
  const mainLine = useMemo(() => data.moves.map(parsePoint), [data.moves]);
  return (
    <div className="flex flex-col gap-3">
      <FileBar
        file={file}
        changed={changed}
        canSave={canSave}
        onClose={onClose}
        onReset={onReset}
        onOpenFile={onOpenFile}
        onSaveFile={onSaveFile}
        showInfo={showInfo}
        onToggleInfo={onToggleInfo}
        game={data.rest.game}
      />
      {showInfo && <GameInfo game={data.rest.game} onChange={onChangeGame} />}
      {mainLine.length > 0 && (
        <GameReview
          review={review}
          ply={startsWithMoves(mainLine, moves) ? moves.length : null}
          onSelectPly={(ply) => onSelectMoves(mainLine.slice(0, ply))}
        />
      )}
      <Trace className="rounded-md border p-3">
        {top.moves.length > 0 && (
          <button
            type="button"
            className="flex w-fit cursor-pointer items-center gap-1.5 rounded-md pointer-coarse:py-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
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
          const label = move
            ? `${i}. ${pointToNotation(move)}`
            : "Start position";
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
            <div
              key={key}
              ref={key === currentKey ? currentRow : undefined}
              style={indent}
              // Clear of the review over the list, and with some of what the
              // row opens for.
              className="min-w-0 scroll-mt-52 scroll-mb-40"
            >
              <NotebookRow
                ply={i}
                label={label}
                player={player}
                variation={!main}
                review={main ? (review.positions[i]?.move ?? null) : null}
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
                onAnalyze={() => onAnalyze(at)}
                onShowMate={(mate) => onShowMate(mateLineOf(at, mate))}
                hasLine={(l) => hasMoves(data, [...at, ...l.map(parsePoint)])}
                onAddLine={(l) => onAddVariation(at, l.map(parsePoint))}
                actions={
                  i > 0 && (
                    <MoveMenu
                      onSetMainLine={main ? undefined : () => onSetMainLine(at)}
                      asksToDelete={() => hasNotesFrom(data, at)}
                      onDelete={() => onDeleteMoves(at)}
                    />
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
