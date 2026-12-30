import { useMemo } from "react";
import type { BookTabState } from "@/app/useBookTab";
import type { DatabaseTabState } from "@/app/useDatabaseTab";
import type { EngineState } from "@/app/useEngine";
import type { MateState } from "@/components/analysis/useMate";
import type { NotebookState } from "@/components/notebook/useNotebook";
import type { GameSnapshotDto, PlayerDto, PointDto } from "@/engine/types";
import {
  computeOverlayContent,
  type BoardMark,
  type BoardOverlay,
} from "@/lib/board-marks";
import { segmentsView, type SegmentsView } from "@/lib/segments";
import type { TabId } from "@/lib/tabs";
import { variationMarks } from "@/lib/variations";

/** What is on the board besides its stones. */
interface BoardLine {
  line: PointDto[];
  /** Who plays the line's first move. */
  lineFirst: PlayerDto;
  marks: BoardMark[];
  segments: SegmentsView | null;
  /** Whether the line's first move has a halo. */
  highlightFirst: boolean;
}

/** What the tab shown has on the board: in Mate mode the rest of the mate
 * line; on the Playbook tab the book's moves; on the Database tab the moves
 * played next; on the Notebook tab the notebook's moves; on the Mate tab the
 * mate found, and on the Engine tab the overlay chosen. */
export function useBoardLine({
  tab,
  game,
  engine,
  mate,
  book,
  database,
  notebook,
  showVariations,
  overlay,
}: {
  tab: TabId;
  game: GameSnapshotDto;
  engine: EngineState;
  mate: MateState;
  book: BookTabState;
  database: DatabaseTabState;
  notebook: NotebookState;
  showVariations: boolean;
  /** The Engine tab's. */
  overlay: BoardOverlay;
}): BoardLine {
  const shownOverlay = tab === "engine" ? overlay : "none";
  const overlayContent = useMemo(
    () =>
      computeOverlayContent(
        shownOverlay,
        engine.currentAnalysis,
        mate.shownRun ?? undefined,
        game.turn,
      ),
    [shownOverlay, engine.currentAnalysis, mate.shownRun, game.turn],
  );
  const segments = useMemo(
    () => (shownOverlay === "segments" ? segmentsView(game.stones) : null),
    [shownOverlay, game.stones],
  );
  const variations = useMemo(
    () =>
      tab === "notebook" && showVariations
        ? variationMarks(notebook.data, game.moves, game.allMoves)
        : [],
    [tab, showVariations, notebook.data, game.moves, game.allMoves],
  );

  const highlightFirst =
    shownOverlay === "pv" || mate.shownRun !== null || mate.mode;
  if (mate.rest !== null) {
    return {
      line: mate.rest,
      lineFirst: game.turn,
      marks: [],
      segments: null,
      highlightFirst,
    };
  }
  if (tab === "playbook" || tab === "database") {
    return {
      line: [],
      lineFirst: game.turn,
      marks: tab === "playbook" ? book.marks : database.marks,
      segments: null,
      highlightFirst,
    };
  }
  return {
    ...overlayContent,
    marks: tab === "notebook" ? variations : overlayContent.marks,
    segments,
    highlightFirst,
  };
}
