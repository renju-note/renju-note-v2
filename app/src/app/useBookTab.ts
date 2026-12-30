import { useEffect, useMemo, useState } from "react";
import type { GameSnapshotDto } from "@/engine/types";
import { bookMarks, type BoardMark } from "@/lib/board-marks";
import { Playbook } from "@/lib/book";
import { errorText } from "@/lib/error-text";
import { movesKey } from "@/lib/points";

let loading: Promise<Playbook> | null = null;

/** The book that comes with the app, read when first asked for; asked for
 * again after a failure. */
function loadBook(): Promise<Playbook> {
  loading ??= Promise.all([
    import("@/book/D4-kagetsu.book?raw"),
    import("@/book/I7-hogetsu.book?raw"),
    import("@/book/D13-yusei.book?raw"),
    import("@/book/I13-suisei.book?raw"),
  ])
    .then((files) => new Playbook(files.map((f) => f.default)))
    .catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

/** The Playbook tab: the winning lines, and what of it is on the board. */
export function useBookTab(
  game: GameSnapshotDto,
  /** Whether the tab is shown. */
  active: boolean,
) {
  const [book, setBook] = useState<Playbook | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active || book !== null) return;
    setError(null);
    loadBook()
      .then(setBook)
      .catch((err) => setError(errorText(err)));
  }, [active, book]);

  /** Whether the book's moves are on the board. */
  const [showMarks, setShowMarks] = useState(true);
  const key = movesKey(game.moves);
  const position = useMemo(
    () => (book === null || !active ? null : book.position(game.moves)),
    // `game.moves` changes with `key`.
    [book, active, key],
  );
  const marks = useMemo<BoardMark[]>(
    () => (showMarks ? bookMarks(position, game.turn) : []),
    [showMarks, position, game.turn],
  );

  return {
    /** The openings the book has; `null` until it is read. */
    openings: book?.openings ?? null,
    /** What it has of the board's position. */
    position,
    /** Why the book could not be read. */
    error,
    showMarks,
    setShowMarks,
    marks,
  };
}

export type BookTabState = ReturnType<typeof useBookTab>;
