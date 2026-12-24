import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { PointDto } from "@/engine/types";
import type { MateLine } from "@/lib/mate";
import {
  EMPTY_NOTEBOOK,
  mateLines,
  withAnalysis,
  withComment,
  withGame,
  withMate,
  withoutMate,
  type NotebookAnalysis,
  type NotebookData,
  type NotebookGame,
} from "@/lib/notebook";
import {
  withGameAsVariation,
  withMainLine,
  withMovesBack,
  withPlayed,
  withVariation,
  withoutMoves,
} from "@/lib/variations";

/** The file a game is of. */
export interface GameFile {
  /** Its path, or its name off the desktop app. */
  path: string;
  /** A notebook, which Save writes to; a text record is not written over:
   * its game is saved as a notebook of its own. */
  notebook: boolean;
}

/** The toast that offers to take a deletion back. */
const DELETED_TOAST = "notebook-deleted";

/**
 * The notebook of the game on the board: its metadata, its moves and
 * variations and what is known by position, the file it is of, and what of it
 * is not saved.
 */
export function useNotebook() {
  const [data, setData] = useState<NotebookData>(EMPTY_NOTEBOOK);
  const dataRef = useRef(data);
  const [file, setFile] = useState<GameFile | null>(null);
  /** The content as last opened, saved or reset. */
  const [saved, setSaved] = useState<NotebookData>(EMPTY_NOTEBOOK);
  /** The user has edited it since: a comment, metadata or the variations,
   * but not only by playing moves. */
  const [written, setWritten] = useState(false);
  /** Whether the game's metadata is shown in the Notebook tab. */
  const [showInfo, setShowInfo] = useState(false);

  const change = useCallback((update: (d: NotebookData) => NotebookData) => {
    dataRef.current = update(dataRef.current);
    setData(dataRef.current);
  }, []);

  /** Another game takes the notebook's place. */
  const open = useCallback(
    (content: NotebookData, from: GameFile | null) => {
      toast.dismiss(DELETED_TOAST);
      change(() => content);
      setFile(from);
      setSaved(content);
      setWritten(false);
    },
    [change],
  );

  /** `content` is now in the file at `path`. */
  const markSaved = useCallback((content: NotebookData, path: string) => {
    setFile({ path, notebook: true });
    setSaved(content);
    // What was written while it was being saved is not.
    if (dataRef.current === content) setWritten(false);
  }, []);

  const setComment = useCallback(
    (moves: PointDto[], comment: string) => {
      change((d) => withComment(d, moves, comment));
      setWritten(true);
    },
    [change],
  );
  const setGame = useCallback(
    (game: NotebookGame) => {
      change((d) => withGame(d, game));
      setWritten(true);
    },
    [change],
  );
  /** Puts the last of `moves`, played on the board, in the tree. */
  const addPlayed = useCallback(
    (moves: PointDto[]) => change((d) => withPlayed(d, moves)),
    [change],
  );
  const addVariation = useCallback(
    (line: PointDto[]) => {
      change((d) => withVariation(d, line));
      setWritten(true);
    },
    [change],
  );
  /** Adds a game as a variation: see `withGameAsVariation`, whose `at` and
   * `added` it gives. */
  const addGame = useCallback(
    (moves: PointDto[], game: NotebookGame) => {
      const {
        data: next,
        at,
        added,
      } = withGameAsVariation(dataRef.current, moves, game);
      if (added) {
        change(() => next);
        setWritten(true);
      }
      return { at, added };
    },
    [change],
  );
  const setMainLine = useCallback(
    (line: PointDto[]) => {
      change((d) => withMainLine(d, line));
      setWritten(true);
    },
    [change],
  );
  /** Deletes the last of `moves` and what follows it, and offers to take
   * that back, `onUndo` then being called. */
  const deleteMoves = useCallback(
    (moves: PointDto[], onUndo: () => void) => {
      const before = dataRef.current;
      change((d) => withoutMoves(d, moves));
      const after = dataRef.current;
      setWritten(true);
      toast("Deleted the moves", {
        id: DELETED_TOAST,
        action: {
          label: "Undo",
          onClick: () => {
            change((d) =>
              d === after ? before : withMovesBack(d, before, moves),
            );
            onUndo();
          },
        },
      });
    },
    [change],
  );
  const addAnalysis = useCallback(
    (moves: PointDto[], analysis: NotebookAnalysis) =>
      change((d) => withAnalysis(d, moves, analysis)),
    [change],
  );
  const keepMate = useCallback(
    (line: MateLine) => change((d) => withMate(d, line)),
    [change],
  );
  const dropMate = useCallback(
    (line: MateLine) => change((d) => withoutMate(d, line)),
    [change],
  );

  /** Every mate kept, by its `mateLineKey`. */
  const lines = useMemo(() => mateLines(data.positions), [data.positions]);

  /** Not as last opened or saved. */
  const changed = data !== saved;

  return {
    data,
    dataRef,
    file,
    saved,
    lines,
    open,
    markSaved,
    setComment,
    setGame,
    addPlayed,
    addVariation,
    addGame,
    setMainLine,
    deleteMoves,
    addAnalysis,
    keepMate,
    dropMate,
    showInfo,
    setShowInfo,
    changed,
    /** Whether Save has something to write. */
    canSave: changed || (file?.notebook !== true && data !== EMPTY_NOTEBOOK),
    /** Whether to ask before another game takes the notebook's place: for
     * what the user wrote, and for any change of a file's game. */
    asksBeforeLeaving: written || (file !== null && changed),
  };
}

export type NotebookState = ReturnType<typeof useNotebook>;
