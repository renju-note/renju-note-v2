import { useCallback, useRef, useState } from "react";
import type { GameSnapshotDto } from "@/engine/types";

export const EMPTY_GAME: GameSnapshotDto = {
  stones: [],
  moves: [],
  allMoves: [],
  ply: 0,
  turn: "black",
  lastMove: null,
  forbiddens: [],
  fourBlock: null,
  outcome: null,
  canUndo: false,
  canRedo: false,
};

/** The game on the board and the status line, which tells what happened to
 * it last. */
export function useGame() {
  const [game, setGame] = useState<GameSnapshotDto>(EMPTY_GAME);
  /** The latest game for the callbacks, before it is rendered. */
  const gameRef = useRef(game);
  gameRef.current = game;
  const [status, setStatus] = useState("");

  /** Changes the game, the status line staying as it is. */
  const replaceGame = useCallback((next: GameSnapshotDto) => {
    gameRef.current = next;
    setGame(next);
  }, []);

  /** Shows `next` on the board. */
  const showGame = useCallback(
    (next: GameSnapshotDto) => {
      replaceGame(next);
      setStatus("");
    },
    [replaceGame],
  );

  return { game, gameRef, status, setStatus, replaceGame, showGame };
}

export type GameState = ReturnType<typeof useGame>;
