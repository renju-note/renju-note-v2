import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { DatabaseView } from "@/components/database/DatabasePanel";
import { useDatabase } from "@/components/database/useDatabase";
import type { EngineClient } from "@/engine/client";
import type {
  DatabaseGameDto,
  DatabaseGameRowDto,
  GameSnapshotDto,
} from "@/engine/types";
import { databaseMarks, type BoardMark } from "@/lib/board-marks";
import { errorText } from "@/lib/error-text";
import { movesKey } from "@/lib/points";

/** Tells that a database's game was taken only up to an illegal move. */
export function warnIllegal({ illegalAt }: DatabaseGameDto) {
  if (illegalAt === null) return;
  toast.warning(`Loaded up to move ${illegalAt - 1}`, {
    description: `Move ${illegalAt} of this game is not legal under Renju's rules.`,
  });
}

/** The Database tab: the database and its search, and what of them is on
 * the board. */
export function useDatabaseTab(
  client: EngineClient,
  game: GameSnapshotDto,
  /** Whether the tab is shown. */
  active: boolean,
) {
  /** The browser's file picker, off the desktop app. */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const database = useDatabase(
    client,
    game.moves,
    movesKey(game.moves),
    active,
    () => fileInputRef.current?.click(),
  );
  const { usePosition } = database.filters;

  const [view, setView] = useState<DatabaseView>("games");
  /** Whether the detailed search conditions are shown. */
  const [showConditions, setShowConditions] = useState(false);

  /** A game found, shown over the board until it is taken or let go. */
  const [preview, setPreview] = useState<DatabaseGameDto | null>(null);
  /** The number of the latest preview: an older one's game is let go. */
  const previewSeqRef = useRef(0);
  const closePreview = useCallback(() => {
    previewSeqRef.current++;
    setPreview(null);
  }, []);
  // A game shown over the board is the database's it was found in.
  useEffect(closePreview, [database.info, closePreview]);

  /** Shows a game found over the board in its own orientation as recorded
   * (as it would be loaded), at the board's position's ply when the search
   * was by position. */
  const showPreview = async (row: DatabaseGameRowDto) => {
    const seq = ++previewSeqRef.current;
    try {
      const found = await client.databaseGame(
        row.index,
        usePosition ? game.moves : null,
      );
      if (seq === previewSeqRef.current) setPreview(found);
    } catch (err) {
      toast.error("Could not read the game", { description: errorText(err) });
    }
  };

  /** Whether the moves played next are on the board. */
  const [showMarks, setShowMarks] = useState(true);
  /** The moves played next in the board's position, if the search is by
   * position. */
  const nextMoves = usePosition ? (database.result?.nextMoves ?? null) : null;
  const marks = useMemo<BoardMark[]>(
    () =>
      showMarks && nextMoves !== null
        ? databaseMarks(nextMoves, game.turn)
        : [],
    [showMarks, nextMoves, game.turn],
  );

  return {
    ...database,
    fileInputRef,
    view,
    setView,
    showConditions,
    setShowConditions,
    preview,
    showPreview,
    closePreview,
    showMarks,
    setShowMarks,
    /** The moves played next, as marks on the board. */
    marks,
    /** The next move played most, which Top move plays. */
    topMove: nextMoves?.[0]?.point ?? null,
  };
}

export type DatabaseTabState = ReturnType<typeof useDatabaseTab>;
