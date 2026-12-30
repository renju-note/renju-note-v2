import { useEffect, useMemo, useState } from "react";
import type { GameSnapshotDto } from "@/engine/types";
import { bookMarks, type BoardMark } from "@/lib/board-marks";
import { OpeningBook } from "@/lib/book";
import { errorText } from "@/lib/error-text";
import { movesKey } from "@/lib/points";

let loading: Promise<OpeningBook> | null = null;

/** The book that comes with the app, read when first asked for; asked for
 * again after a failure. */
function loadBook(): Promise<OpeningBook> {
  loading ??= import("@/book/openings.book?raw")
    .then((file) => new OpeningBook(file.default))
    .catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

/** The Playbook tab: the opening book, and what of it is on the board. */
export function useBookTab(
  game: GameSnapshotDto,
  /** Whether the tab is shown. */
  active: boolean,
) {
  const [book, setBook] = useState<OpeningBook | null>(null);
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
  const page = useMemo(
    () =>
      book === null || !active
        ? null
        : {
            sources: book.sources,
            opening: book.opening(game.moves),
            position: book.position(game.moves),
            moves: book.moves(game.moves),
          },
    // `game.moves` changes with `key`.
    [book, active, key],
  );
  const moves = page?.moves ?? null;
  const marks = useMemo<BoardMark[]>(
    () => (showMarks ? bookMarks(moves, game.turn) : []),
    [showMarks, moves, game.turn],
  );

  return {
    /** What the book has of the board's position; `null` until it is read. */
    page,
    /** Why the book could not be read. */
    error,
    showMarks,
    setShowMarks,
    marks,
  };
}

export type BookTabState = ReturnType<typeof useBookTab>;
export type BookPage = NonNullable<BookTabState["page"]>;
