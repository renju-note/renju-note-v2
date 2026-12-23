import { useCallback, useMemo, useRef, useState } from "react";
import { movesKey, type MateLine, type PointDto } from "@/engine/types";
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

/** The file a game is of. */
export interface GameFile {
  /** Its path, or its name off the desktop app. */
  path: string;
  /** A notebook, which Save writes to; a text record is not written over:
   * its game is saved as a notebook of its own. */
  notebook: boolean;
}

/** A game with its notebook, as opened or saved. */
export interface NotebookContent {
  moves: PointDto[];
  data: NotebookData;
}

const EMPTY: NotebookContent = { moves: [], data: EMPTY_NOTEBOOK };

/**
 * The notebook of the game on the board: its metadata and what is known by
 * position, the file it is of, and what of it is not saved. The moves are
 * the board's: they are given where they matter.
 */
export function useNotebook() {
  const [data, setData] = useState<NotebookData>(EMPTY_NOTEBOOK);
  const dataRef = useRef(data);
  const [file, setFile] = useState<GameFile | null>(null);
  /** The content as last opened, saved or reset. */
  const [saved, setSaved] = useState<NotebookContent>(EMPTY);
  /** The user has written in it since: a comment or metadata. */
  const [written, setWritten] = useState(false);

  const change = useCallback((update: (d: NotebookData) => NotebookData) => {
    dataRef.current = update(dataRef.current);
    setData(dataRef.current);
  }, []);

  /** Another game takes the notebook's place. */
  const open = useCallback(
    (content: NotebookContent, from: GameFile | null) => {
      change(() => content.data);
      setFile(from);
      setSaved(content);
      setWritten(false);
    },
    [change],
  );

  /** `content` is now in the file at `path`. */
  const markSaved = useCallback((content: NotebookContent, path: string) => {
    setFile({ path, notebook: true });
    setSaved(content);
    // What was written while it was being saved is not.
    if (dataRef.current === content.data) setWritten(false);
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

  /** Whether the notebook with `moves` is not as last opened or saved. */
  const isChanged = (moves: PointDto[]): boolean =>
    data !== saved.data || movesKey(moves) !== movesKey(saved.moves);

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
    addAnalysis,
    keepMate,
    dropMate,
    isChanged,
    /** Whether Save has something to write. */
    canSave: (moves: PointDto[]): boolean =>
      isChanged(moves) ||
      (file?.notebook !== true &&
        (moves.length > 0 || data !== EMPTY_NOTEBOOK)),
    /** Whether to ask before another game takes the notebook's place: for
     * what the user wrote, and for any change of a file's game. */
    asksBeforeLeaving: (moves: PointDto[]): boolean =>
      written || (file !== null && isChanged(moves)),
  };
}
