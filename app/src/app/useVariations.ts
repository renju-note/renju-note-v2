import { useCallback } from "react";
import { toast } from "sonner";
import type { EngineState } from "@/app/useEngine";
import type { GameState } from "@/app/useGame";
import type { NotebookState } from "@/components/notebook/useNotebook";
import type { EngineClient } from "@/engine/client";
import type { PointDto } from "@/engine/types";
import { errorText } from "@/lib/error-text";
import { samePoint } from "@/lib/points";
import {
  hasMoves,
  lineThrough,
  nextMoves,
  startsWithMoves,
} from "@/lib/variations";

/** The notebook's moves and variations, walked and edited with the board
 * kept in step. */
export function useVariations({
  client,
  board,
  engine,
  notebook,
}: {
  client: EngineClient;
  board: GameState;
  engine: EngineState;
  notebook: NotebookState;
}) {
  const { gameRef, replaceGame } = board;
  const { navigateTo } = engine;
  const { dataRef } = notebook;

  /** Shows the position after `moves`, on the board's line if it goes
   * through it. */
  const showMoves = useCallback(
    (moves: PointDto[]) =>
      navigateTo(
        lineThrough(dataRef.current, moves, gameRef.current.allMoves),
        moves.length,
      ),
    [dataRef, gameRef, navigateTo],
  );

  /** Shows the move played instead of the board's last, the one `step` after
   * it in the tree: false when there is none. */
  const showSibling = useCallback(
    (step: 1 | -1): boolean => {
      const { moves } = gameRef.current;
      const last = moves.at(-1);
      if (!last) return false;
      const before = moves.slice(0, -1);
      const siblings = nextMoves(dataRef.current, before);
      const at = siblings.findIndex((p) => samePoint(p, last));
      const target = siblings[at + step];
      if (at < 0 || !target) return false;
      void showMoves([...before, target]);
      return true;
    },
    [dataRef, gameRef, showMoves],
  );

  /** The variations have changed: the board's line goes on as the tree does
   * now, the position staying. */
  const refreshLine = () => {
    const { moves, allMoves } = gameRef.current;
    const line = lineThrough(
      dataRef.current,
      hasMoves(dataRef.current, allMoves) ? allMoves : moves,
    );
    replaceGame({
      ...gameRef.current,
      allMoves: line,
      canRedo: line.length > moves.length,
    });
  };

  /** Adds `line`, an engine's or a mate's after the position of `moves`, as
   * a variation. */
  const add = async (moves: PointDto[], line: PointDto[]) => {
    const all = [...moves, ...line];
    try {
      // An engine's line may break the rules.
      await client.gameSnapshot(all, all.length);
      notebook.addVariation(all);
      refreshLine();
      toast.success("Added the variation");
    } catch (err) {
      toast.error("Could not add the variation", {
        description: errorText(err),
      });
    }
  };

  /** Makes the line through the position of `moves` the game's moves. */
  const setMainLine = (moves: PointDto[]) =>
    notebook.setMainLine(
      lineThrough(dataRef.current, moves, gameRef.current.allMoves),
    );

  /** Deletes the last of `moves` and what follows it. The board, if it is
   * past them, goes back to the position before them. */
  const deleteMoves = (moves: PointDto[]) => {
    const shown = gameRef.current.moves;
    const inside = startsWithMoves(shown, moves);
    // A search there would note its results on a position that is gone.
    if (inside) {
      engine.stop();
      void engine.stopSearch();
    }
    const show = (position: PointDto[]) => {
      if (inside) void showMoves(position);
      else refreshLine();
    };
    notebook.deleteMoves(moves, () => show(shown));
    show(moves.slice(0, -1));
  };

  return { showMoves, showSibling, refreshLine, add, setMainLine, deleteMoves };
}

export type VariationsState = ReturnType<typeof useVariations>;
