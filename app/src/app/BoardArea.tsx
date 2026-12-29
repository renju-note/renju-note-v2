import type { RefObject } from "react";
import type { BookTabState } from "@/app/useBookTab";
import type { DatabaseTabState } from "@/app/useDatabaseTab";
import type { EngineState } from "@/app/useEngine";
import { useBoardLine } from "@/app/useBoardLine";
import type { MateState } from "@/components/analysis/useMate";
import { BoardView } from "@/components/board/BoardView";
import type { DisplayOptions } from "@/components/board/OptionsMenu";
import type { NotebookState } from "@/components/notebook/useNotebook";
import type { GameSnapshotDto, PointDto } from "@/engine/types";
import { stonesOf } from "@/lib/board-animation";
import type { BoardOverlay } from "@/lib/board-marks";
import type { TabId } from "@/lib/tabs";

/** The board with what the tab shown has on it, or under a game found in the
 * database. */
export function BoardArea({
  boardRef,
  tab,
  game,
  engine,
  mate,
  book,
  database,
  notebook,
  options,
  overlay,
  focus,
  onHover,
}: {
  /** Wraps the board, whose SVG Save screenshot renders. */
  boardRef: RefObject<HTMLDivElement | null>;
  tab: TabId;
  game: GameSnapshotDto;
  engine: EngineState;
  mate: MateState;
  book: BookTabState;
  database: DatabaseTabState;
  notebook: NotebookState;
  options: DisplayOptions;
  overlay: BoardOverlay;
  /** A point pointed out: the row hovered in a tab's table. */
  focus: PointDto | null;
  onHover: (p: PointDto | null) => void;
}) {
  const { line, marks, segments, lineFirst, highlightFirst } = useBoardLine({
    tab,
    game,
    engine,
    mate,
    book,
    database,
    notebook,
    showVariations: options.variations,
    overlay,
  });
  const { preview } = database;
  const shared = {
    showNumbers: options.numbers,
    boardColor: options.boardColor,
  };

  return (
    <div ref={boardRef} className="relative">
      <div inert={preview !== null}>
        {preview ? (
          <BoardView
            {...shared}
            stones={stonesOf(preview.moves)}
            lastMove={preview.moves.at(-1) ?? null}
            veil
            forbiddens={[]}
            line={[]}
            lineFirst={game.turn}
            lineStart={1}
            highlightFirst={false}
            finish={[]}
            marks={[]}
            hoverStone={null}
            focus={null}
            onPlay={() => {}}
            onHoverPoint={onHover}
          />
        ) : (
          <BoardView
            {...shared}
            stones={mate.stones}
            // In Mate mode, only the mate's moves are marked last: not the
            // game's own, on the mate's base.
            lastMove={mate.step === 0 ? null : game.lastMove}
            veil={false}
            forbiddens={options.forbiddens ? game.forbiddens : []}
            line={line}
            lineFirst={lineFirst}
            lineStart={
              game.ply + mate.numberOffset + (lineFirst === game.turn ? 1 : 2)
            }
            highlightFirst={highlightFirst}
            finish={mate.finish}
            marks={marks}
            segments={segments}
            hoverStone={mate.hoverStone(engine.humanToMove)}
            focus={focus && { point: focus, player: game.turn }}
            onPlay={(p) => {
              if (!mate.play(p)) void engine.playMove(p);
            }}
            onHoverPoint={onHover}
          />
        )}
      </div>
    </div>
  );
}
