import { useCallback, useEffect, useRef, useState } from "react";
import type { MateReport } from "@/components/analysis/useMate";
import type { EngineClient } from "@/engine/client";
import type { GameSnapshotDto, PlayerDto, PointDto } from "@/engine/types";
import { errorText } from "@/lib/error-text";
import type { NotebookAnalysis } from "@/lib/notebook";

/** How a search of the game's review ended: with the engine that searched, or
 * what went wrong. */
export type SearchEnd =
  { engine: NotebookAnalysis["engine"] } | { error: string };

/** A search by an engine, or a direct call of quintet's mate solver, under
 * way. */
export interface Thinking {
  seq: number;
  kind: "search" | "mate";
  since: number;
  engine: string;
  turn: PlayerDto;
  moves: PointDto[];
  autoPlay: boolean;
  /** The search's time limit, or `null` for none. */
  timeMs: number | null;
  /** In Auto mode, a move found before the search is stopped is not played:
   * the player has no limits (`analyze`), or the position was gone back to. */
  holdMove: boolean;
  /** A search of the game's review, which is not among the Engine
   * tab's candidates:
   * called when it ends by itself. */
  onEnd?: (end: SearchEnd) => void;
  /** A mate call's answer goes here. */
  onMate?: (report: MateReport) => void;
  /** A mate call in Mate mode, after the defender left the mate line: the
   * defender's move stays on the board until the answer comes. */
  deviation?: boolean;
}

/** The seconds since `thinking` started, `null` while there is none. */
export function useElapsedSec(thinking: Thinking | null): number | null {
  const [elapsed, setElapsed] = useState<number | null>(null);
  useEffect(() => {
    if (!thinking) {
      setElapsed(null);
      return;
    }
    const update = () =>
      setElapsed((performance.now() - thinking.since) / 1000);
    update();
    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [thinking]);
  return elapsed;
}

/** What the engine or the mate solver is thinking about, and the board's
 * own moves: one of them at a time, a new one ending the last. */
export function useThinking(
  client: EngineClient,
  setStatus: (status: string) => void,
) {
  const [thinking, setThinking] = useState<Thinking | null>(null);
  const thinkingRef = useRef<Thinking | null>(null);
  /** The number of the latest search, mate call or move of the board: what
   * an older one gives is dropped. */
  const seqRef = useRef(0);
  /** The board is on its way to another position. */
  const movingRef = useRef(false);

  /** Shows what is thought about, kept in `thinkingRef` too for the
   * callbacks. */
  const showThinking = useCallback((next: Thinking | null) => {
    thinkingRef.current = next;
    setThinking(next);
  }, []);

  const stopSearch = useCallback(async () => {
    seqRef.current += 1;
    movingRef.current = false;
    showThinking(null);
    await client.stopSearch();
  }, [client, showThinking]);

  /** Shows `next` and starts its job with `start`: a job that cannot start
   * ends with its error, unless another has started since. */
  const runThinking = useCallback(
    async (next: Thinking, start: () => Promise<unknown>) => {
      showThinking(next);
      try {
        await start();
      } catch (err) {
        if (thinkingRef.current?.seq === next.seq) {
          showThinking(null);
          setStatus(errorText(err));
        }
      }
    },
    [setStatus, showThinking],
  );

  /** Stops the search and shows the board that `read` gives with `show`,
   * unless something else has started since. */
  const moveBoard = useCallback(
    async (
      read: () => Promise<GameSnapshotDto>,
      show: (next: GameSnapshotDto) => void,
    ) => {
      // Mark the move in flight before the stop yields: stopping clears
      // `thinking`, and the auto-play effect must not start a search on the
      // old position in the render that follows.
      const stopping = stopSearch();
      movingRef.current = true;
      const seq = seqRef.current;
      const isCurrent = () => seqRef.current === seq;
      await stopping;
      try {
        const next = await read();
        if (isCurrent()) show(next);
      } catch (err) {
        if (isCurrent()) setStatus(errorText(err));
      } finally {
        if (isCurrent()) movingRef.current = false;
      }
    },
    [setStatus, stopSearch],
  );

  return {
    thinking,
    thinkingRef,
    seqRef,
    movingRef,
    showThinking,
    stopSearch,
    runThinking,
    moveBoard,
  };
}
