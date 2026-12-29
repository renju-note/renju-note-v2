import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { EngineState } from "@/app/useEngine";
import { EMPTY_GAME, type GameState } from "@/app/useGame";
import type {
  GameFile,
  NotebookState,
} from "@/components/notebook/useNotebook";
import type { EngineClient } from "@/engine/client";
import type { GameSnapshotDto, PointDto, RecordDto } from "@/engine/types";
import { errorText } from "@/lib/error-text";
import { countOf } from "@/lib/format";
import { downloadBlob } from "@/lib/image";
import {
  EMPTY_NOTEBOOK,
  looksLikeNotebook,
  notebookFileName,
  notebookOf,
  openNotebook,
  parsePoint,
  toNotebook,
  type NotebookData,
} from "@/lib/notebook";

/** A game to load, with its notebook if it has one. */
interface LoadedGame {
  /** Where the game is from, if there is something to say of it. */
  label: string | null;
  moves: PointDto[];
  data?: NotebookData;
  /** The file the game is of: none when pasted or from the database. */
  file?: GameFile | null;
}

/** The games of a text with several, to pick one from. */
interface GameChoice {
  records: RecordDto[];
  file: GameFile | null;
}

/** What the status line says of a game loaded from `label`. */
function loadedText(game: GameSnapshotDto, label: string | null): string {
  const length = game.allMoves.length;
  const what =
    length === 0
      ? "Loaded an empty board"
      : `Loaded ${countOf(length, "move")}`;
  const at = game.ply < length ? `, at move ${game.ply}` : "";
  return `${what}${at}${label ? ` (${label})` : ""}`;
}

/** Runs `task`, telling what went wrong under `title`: `null` then. */
async function orToast<T>(
  title: string,
  task: () => Promise<T>,
): Promise<T | null> {
  try {
    return await task();
  } catch (err) {
    toast.error(title, { description: errorText(err) });
    return null;
  }
}

/** Another game in the notebook's place, from a file, a text or the
 * database, and the notebook's own file. */
export function useGameFile({
  client,
  board,
  engine,
  notebook,
  forgetMates,
  stopReview,
}: {
  client: EngineClient;
  board: GameState;
  engine: EngineState;
  notebook: NotebookState;
  /** Drops what the Mate tab has of the game. */
  forgetMates: () => void;
  /** Ends the review of the game. */
  stopReview: () => void;
}) {
  const { setStatus, showGame } = board;
  const { stop: stopEngine, stopSearch, forgetAnalyses } = engine;
  const { asksBeforeLeaving, open: openInNotebook } = notebook;

  const [choice, setChoice] = useState<GameChoice | null>(null);
  /** The browser's file picker, for Open off the desktop app. */
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** Answers the dialog that asks whether unsaved changes may go; `null`
   * while it is closed. */
  const [discardQuestion, setDiscardQuestion] = useState<{
    answer: (discard: boolean) => void;
  } | null>(null);

  /** Loads a game, shown at `ply` (else its end), and gives whether it
   * could. */
  const loadGame = useCallback(
    async (loaded: LoadedGame, ply = loaded.moves.length): Promise<boolean> => {
      stopEngine();
      stopReview();
      await stopSearch();
      const next = await orToast("Could not load the game", () =>
        client.gameSnapshot(loaded.moves, ply),
      );
      if (next === null) return false;
      showGame(next);
      openInNotebook(
        loaded.data ?? notebookOf(next.allMoves),
        loaded.file ?? null,
      );
      forgetAnalyses();
      forgetMates();
      setStatus(loadedText(next, loaded.label));
      return true;
    },
    [
      client,
      forgetAnalyses,
      forgetMates,
      openInNotebook,
      setStatus,
      showGame,
      stopEngine,
      stopReview,
      stopSearch,
    ],
  );

  /** Loads the game in `text`, a notebook or move lists, the game then being
   * that of the file at `path` if given; with several games, offers them to
   * pick from. Gives whether there is a game, or several. */
  const loadText = async (
    text: string,
    path: string | null,
  ): Promise<boolean> => {
    const fileOf = (isNotebook: boolean) =>
      path === null ? null : { path, notebook: isNotebook };
    if (looksLikeNotebook(text)) {
      const data = openNotebook(await client.parseNotebook(text));
      return loadGame({
        label: path,
        moves: data.moves.map(parsePoint),
        data,
        file: fileOf(true),
      });
    }
    const file = fileOf(false);
    const records = await client.parseRecords(text);
    if (records.length > 1) {
      setChoice({ records, file });
      return true;
    }
    if (records.length === 0 && text.trim() !== "") {
      toast.error("Could not load the game", {
        description: "No moves found in the text",
      });
      return false;
    }
    return loadGame({ label: path, moves: records[0]?.moves ?? [], file });
  };

  /** Loads the game of the file `read` gives, if any. */
  const loadFile = (
    read: () => Promise<{ path: string; text: string } | null>,
  ) =>
    orToast("Could not open the file", async () => {
      const file = await read();
      if (file !== null) await loadText(file.text, file.path);
    });

  /** Loads the game of a file picked in the browser or dropped. */
  const loadBrowserFile = (file: File) =>
    loadFile(async () => ({ path: file.name, text: await file.text() }));

  /** Loads the game in a text of no file. Gives whether there is one, or
   * several to pick from. */
  const loadPasted = async (text: string): Promise<boolean> =>
    (await orToast("Could not load the game", () => loadText(text, null))) ??
    false;

  /** Whether another game may take the notebook's place: asked when it has
   * unsaved changes. */
  const mayDiscard = async (): Promise<boolean> => {
    if (!asksBeforeLeaving) return true;
    return new Promise((resolve) =>
      setDiscardQuestion({
        answer: (discard) => {
          setDiscardQuestion(null);
          resolve(discard);
        },
      }),
    );
  };

  // The browser asks before the page goes with unsaved changes.
  useEffect(() => {
    if (client.isNative || !asksBeforeLeaving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [client, asksBeforeLeaving]);

  /** Open: the system's open dialog, or the browser's file picker. */
  const openFile = async () => {
    if (!(await mayDiscard())) return;
    if (client.openGameFile) await loadFile(client.openGameFile);
    else fileInputRef.current?.click();
  };

  /** Close: an empty board for a new game, of no file. */
  const close = () => {
    stopEngine();
    stopReview();
    void stopSearch();
    showGame(EMPTY_GAME);
    forgetAnalyses();
    forgetMates();
    openInNotebook(EMPTY_NOTEBOOK, null);
  };

  /** Reset: back to the notebook as recorded in the game's file. */
  const reset = () => {
    const { file, saved } = notebook;
    if (file === null) return;
    void loadGame({
      label: file.path,
      moves: saved.moves.map(parsePoint),
      data: saved,
      file,
    });
  };

  /** Writes `text`, and gives the file it is in: the notebook's own, or
   * where the system's save dialog says for a game of no notebook file
   * (`null` when cancelled); off the desktop app, a download. */
  const write = async (text: string): Promise<string | null> => {
    const { file } = notebook;
    const own = file?.notebook ? file.path : null;
    const name = notebookFileName(file?.path ?? null);
    if (client.saveGameFile && client.saveFile) {
      if (own === null) return client.saveGameFile(text, name);
      await client.saveFile(own, text);
      return own;
    }
    const download = own ?? name;
    downloadBlob(new Blob([text], { type: "application/json" }), download);
    return download;
  };

  const save = () =>
    orToast("Could not save the notebook", async () => {
      const content = notebook.dataRef.current;
      const path = await write(
        await client.formatNotebook(toNotebook(content)),
      );
      if (path === null) return;
      notebook.markSaved(content, path);
      toast.success("Saved the notebook", { description: path });
    });

  return {
    loadGame,
    loadFile,
    loadBrowserFile,
    loadPasted,
    mayDiscard,
    openFile,
    save,
    close,
    reset,
    fileInputRef,
    /** The games to pick one from: none unless a text had several. */
    choice: choice?.records ?? [],
    pick: (record: RecordDto) => {
      setChoice(null);
      void loadGame({ ...record, file: choice?.file });
    },
    cancelChoice: () => setChoice(null),
    discardQuestion,
  };
}

export type GameFileState = ReturnType<typeof useGameFile>;
