import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { EngineState } from "@/app/useEngine";
import type { GameState } from "@/app/useGame";
import type { NotebookState } from "@/components/notebook/useNotebook";
import type { EngineClient } from "@/engine/client";
import type { OutcomeDto } from "@/engine/types";
import { parsePoint, positionKey } from "@/lib/notebook";
import {
  engineDisplayName,
  reviewPlayer,
  type Players,
  type PlayerSettings,
} from "@/lib/players";
import {
  mainEngine,
  pendingPositions,
  reviewGame,
  reviewLength,
  type EngineId,
  type ReviewPlan,
} from "@/lib/review";

/** The times a position may be given, in milliseconds. */
export const REVIEW_TIMES = [1000, 2000, 5000, 10_000] as const;

interface ReviewRun extends ReviewPlan {
  player: PlayerSettings;
  /** The game's moves at the start, joined with commas: the review goes on
   * while the game still starts with them. */
  game: string;
}

/**
 * The review of the whole game: the engine searches its positions one after
 * the other, keeping what it finds in the notebook. Moving on the board
 * meanwhile only starts the search under way again.
 */
export function useReview({
  client,
  board,
  engine,
  notebook,
  players,
}: {
  client: EngineClient;
  board: GameState;
  engine: EngineState;
  notebook: NotebookState;
  players: Players;
}) {
  const { game } = board;
  const { thinking, thinkingRef, movingRef, analyse, stopSearch } = engine;
  const { data } = notebook;
  const [timeMs, setTimeMs] = useState<number>(REVIEW_TIMES[1]);
  const [run, setRun] = useState<ReviewRun | null>(null);
  /** The engine of the last review, by the name in the settings. */
  const knownRef = useRef<{ of: string; id: EngineId } | null>(null);

  const moves = data.moves.join(",");
  /** How the game's last move left the board, for the game `of`. */
  const [ending, setEnding] = useState<{
    of: string;
    outcome: OutcomeDto | null;
  }>({ of: "", outcome: null });
  useEffect(() => {
    let current = true;
    const line = moves === "" ? [] : moves.split(",").map(parsePoint);
    client.gameSnapshot(line, line.length).then(
      ({ outcome }) => current && setEnding({ of: moves, outcome }),
      () => current && setEnding({ of: moves, outcome: null }),
    );
    return () => {
      current = false;
    };
  }, [client, moves]);
  const outcome = ending.of === moves ? ending.outcome : null;

  const stop = useCallback(() => {
    setRun(null);
    if (thinkingRef.current?.onEnd) void stopSearch();
  }, [stopSearch, thinkingRef]);

  const start = () => {
    engine.stop();
    const player = reviewPlayer(players);
    const known = knownRef.current;
    const next: ReviewRun = {
      timeMs,
      player,
      engine: known?.of === engineDisplayName(player) ? known.id : null,
      done: new Set(),
      game: moves,
    };
    if (pendingPositions(data, next, outcome !== null).length === 0) {
      toast.info("The whole game is analysed", {
        description: "Pick a longer time to analyse it more deeply",
      });
      return;
    }
    setRun(next);
  };

  const pending = useMemo(
    () => run && pendingPositions(data, run, outcome !== null),
    [data, outcome, run],
  );
  const next = pending?.[0];
  const nextKey = next && positionKey(next);

  // Whenever idle, the next position. `game` is there for the moves of the
  // board: one on its way holds the next search back.
  useEffect(() => {
    if (!run) return;
    if (!`${moves},`.startsWith(`${run.game},`)) {
      stop();
      return;
    }
    if (ending.of !== moves) return;
    if (thinking || thinkingRef.current || movingRef.current) return;
    if (!next || nextKey === undefined) {
      setRun(null);
      return;
    }
    void analyse(next, run.player, run.timeMs, (end) => {
      if ("error" in end) {
        setRun(null);
        return;
      }
      knownRef.current = {
        of: engineDisplayName(run.player),
        id: end.engine,
      };
      setRun(
        (r) =>
          r && {
            ...r,
            engine: end.engine,
            done: new Set(r.done).add(nextKey),
          },
      );
    });
    // `next` is a new array whenever the notebook changes: its key tells.
  }, [analyse, ending, game, moves, movingRef, nextKey, run, stop, thinking]);

  const positions = useMemo(
    () => reviewGame(data, run?.engine ?? mainEngine(data), outcome),
    [data, outcome, run?.engine],
  );
  const total = reviewLength(data.moves.length, outcome !== null);

  return {
    /** The game's positions, with what is known of each. */
    positions,
    timeMs,
    setTimeMs,
    /** How far the review under way is. */
    progress: pending && { done: total - pending.length, total },
    /** How many positions a review has. */
    total,
    start,
    stop,
  };
}

export type ReviewState = ReturnType<typeof useReview>;
