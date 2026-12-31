import type { ReactNode } from "react";
import type { BookTabState } from "@/app/useBookTab";
import type { DatabaseTabState } from "@/app/useDatabaseTab";
import type { EngineState } from "@/app/useEngine";
import type { MateState } from "@/components/analysis/useMate";
import {
  ActionsMenu,
  type ActionsMenuProps,
} from "@/components/board/ActionsMenu";
import { BackToNotebook } from "@/components/board/BackToNotebook";
import { BoardControls } from "@/components/board/BoardControls";
import { BookControls, BookMovesToggle } from "@/components/board/BookControls";
import {
  NextMovesToggle,
  PreviewActions,
  PreviewLine,
  TopMoveButton,
} from "@/components/board/DatabaseControls";
import { EngineControls, OverlayMenu } from "@/components/board/EngineControls";
import {
  MateMainButton,
  MateSideControls,
} from "@/components/board/MateControls";
import { NotebookControls } from "@/components/board/NotebookControls";
import {
  OptionsMenu,
  type DisplayOptions,
} from "@/components/board/OptionsMenu";
import type {
  DatabaseGameDto,
  GameSnapshotDto,
  PointDto,
} from "@/engine/types";
import type { BoardOverlay } from "@/lib/board-marks";
import type { NavKind } from "@/lib/navigation";
import type { TabId } from "@/lib/tabs";

/** The toolbar under the board, with the controls of the tab shown. */
export function BoardToolbar({
  tab,
  onSelectTab,
  portrait,
  game,
  engine,
  engineSides,
  onStartEngine,
  onOpenEngine,
  mate,
  onOpenMate,
  onOpenVct,
  book,
  database,
  onPlayMove,
  onGoToPly,
  onReplaceGame,
  onAddGame,
  onNavigate,
  options,
  onChangeOptions,
  overlay,
  onSelectOverlay,
  actions,
}: {
  tab: TabId;
  onSelectTab: (tab: TabId) => void;
  portrait: boolean;
  game: GameSnapshotDto;
  engine: EngineState;
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  onStartEngine: () => void;
  /** Goes to the Engine tab and starts the engine there, if it plays a
   * colour. */
  onOpenEngine: () => void;
  mate: MateState;
  /** Goes to the Mate tab and solves the board's position there. */
  onOpenMate: () => void;
  /** The same, with a VCT. */
  onOpenVct: () => void;
  book: BookTabState;
  database: DatabaseTabState;
  onPlayMove: (p: PointDto) => void;
  /** Goes to the position after that many of the board's moves. */
  onGoToPly: (ply: number) => void;
  /** Puts a game found in place of the notebook's. */
  onReplaceGame: (game: DatabaseGameDto) => void;
  /** Adds a game found to the notebook as a variation. */
  onAddGame: (game: DatabaseGameDto) => void;
  onNavigate: (kind: NavKind) => void;
  options: DisplayOptions;
  onChangeOptions: (options: DisplayOptions) => void;
  overlay: BoardOverlay;
  onSelectOverlay: (overlay: BoardOverlay) => void;
  actions: ActionsMenuProps;
}) {
  const { preview } = database;
  const { playNowMove } = engine;

  /** The tab's main buttons and its other controls. */
  const controls: Record<TabId, { main: ReactNode; side: ReactNode }> = {
    notebook: {
      main: (
        <NotebookControls
          engineSides={engineSides}
          onPlaybook={() => onSelectTab("playbook")}
          onEngine={onOpenEngine}
          onMate={onOpenMate}
          onDatabase={() => onSelectTab("database")}
        />
      ),
      side: null,
    },
    engine: {
      main: (
        <EngineControls
          autoPlaying={engine.autoPlaying}
          engineSides={engineSides}
          canPlayNow={playNowMove !== null}
          onStart={onStartEngine}
          onStop={engine.stop}
          onPlayNow={() => {
            if (playNowMove) void engine.playMove(playNowMove);
          }}
        />
      ),
      side: <OverlayMenu overlay={overlay} onSelect={onSelectOverlay} />,
    },
    mate: {
      main: (
        <MateMainButton mate={mate} onStop={() => void engine.stopSearch()} />
      ),
      side: <MateSideControls mate={mate} />,
    },
    playbook: {
      main: (
        <BookControls
          position={book.position}
          lastPly={book.lastPly}
          onPlay={onPlayMove}
          mustBlock={game.fourBlock !== null}
          onBack={onGoToPly}
          onMate={onOpenVct}
        />
      ),
      side: (
        <BookMovesToggle
          shown={book.showMarks}
          onChange={book.setShowMarks}
        />
      ),
    },
    database: {
      main: preview ? (
        <PreviewActions
          onReplace={() => onReplaceGame(preview)}
          onAdd={() => onAddGame(preview)}
        />
      ) : (
        <TopMoveButton move={database.topMove} onPlay={onPlayMove} />
      ),
      side: (
        <NextMovesToggle
          shown={database.showMarks}
          onChange={database.setShowMarks}
        />
      ),
    },
  };

  // The arrows walk the mate in Mate mode, and nothing while stones are
  // added.
  const { step, line } = mate;
  const canUndo = step !== null ? step > 0 : !mate.editing && game.canUndo;
  const canRedo =
    line !== null && step !== null
      ? !mate.deviating && step < line.path.length
      : !mate.editing && game.canRedo;

  return (
    <BoardControls
      canUndo={canUndo}
      canRedo={canRedo}
      walksMate={mate.mode}
      onNavigate={onNavigate}
      options={
        <OptionsMenu
          options={options}
          onChange={onChangeOptions}
          offersSide={!portrait}
        />
      }
      actions={<ActionsMenu {...actions} />}
      preview={
        preview && (
          <PreviewLine game={preview} onClose={database.closePreview} />
        )
      }
      back={
        portrait &&
        tab !== "notebook" && (
          <BackToNotebook onBack={() => onSelectTab("notebook")} />
        )
      }
      {...controls[tab]}
    />
  );
}
