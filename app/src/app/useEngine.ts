import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "@/app/useGame";
import { useThinking, type SearchEnd, type Thinking } from "@/app/useThinking";
import type { StartMateCall } from "@/components/analysis/useMate";
import type { NotebookState } from "@/components/notebook/useNotebook";
import type { EngineClient } from "@/engine/client";
import type {
  EngineParamDto,
  EngineReportDto,
  GameSnapshotDto,
  PlayerDto,
  PointDto,
  RootAnalysisDto,
} from "@/engine/types";
import { bestSoFar, withReport, type AnalysisState } from "@/lib/analyses";
import { errorText } from "@/lib/error-text";
import { analysisOf, turnAt, type NotebookAnalysis } from "@/lib/notebook";
import {
  analyzesOnly,
  engineDisplayName,
  multipvOn,
  playerLimits,
  playerOf,
  samePlayers,
  searchParams,
  type Players,
  type PlayerSettings,
} from "@/lib/players";
import { movesKey } from "@/lib/points";
import { lineThrough } from "@/lib/variations";

/** H8, the centre: the built-in engine's first move on the empty board. */
const OPENING_MOVE: PointDto = { x: 7, y: 7 };

/** What the running search's results are recorded with. */
interface SearchRecord {
  seq: number;
  engine: NotebookAnalysis["engine"];
  limits: NonNullable<NotebookAnalysis["limits"]>;
  root: RootAnalysisDto | undefined;
}

/**
 * The engine: its searches and mate calls, what they found, and Auto mode,
 * in which it plays the colours not set to Manual. The board's moves go
 * through here too, as each of them ends the search under way.
 */
export function useEngine({
  client,
  board,
  players,
  engineParams,
  notebook,
}: {
  client: EngineClient;
  board: GameState;
  /** What the engine plays with: a change restarts it while it runs. */
  players: Players;
  /** The parameters as the engine reports them. */
  engineParams: EngineParamDto[];
  notebook: NotebookState;
}) {
  const { game, gameRef, setStatus, showGame } = board;
  const { addAnalysis, addPlayed, dataRef: notebookRef } = notebook;
  const {
    thinking,
    thinkingRef,
    seqRef,
    movingRef,
    showThinking,
    stopSearch,
    runThinking,
    moveBoard,
  } = useThinking(client, setStatus);

  const [analyses, setAnalyses] = useState<AnalysisState[]>([]);
  const recordRef = useRef<SearchRecord | null>(null);

  /** Auto mode, between Start and Stop. */
  const [autoPlaying, setAutoPlayingState] = useState(false);
  const autoPlayingRef = useRef(false);
  const setAutoPlaying = useCallback((next: boolean) => {
    autoPlayingRef.current = next;
    setAutoPlayingState(next);
  }, []);

  /** Where a navigation is on its way to, while `seq` is the latest. */
  const navigationRef = useRef<{
    seq: number;
    line: PointDto[];
    ply: number;
  } | null>(null);
  /** The position the arrows went to while the engine plays: it is analysed,
   * but no move is played there by itself while it has moves to redo: the
   * board stays on the line being walked. */
  const visitedRef = useRef<GameSnapshotDto | null>(null);
  /** Whether a move found in `g` waits for Play now: see `visitedRef`. */
  const holdsMoveAt = useCallback(
    (g: GameSnapshotDto) => visitedRef.current === g && g.canRedo,
    [],
  );

  // --- The board's moves ---

  /** Shows the game after a move played: the move is in the notebook, and
   * the board on the line that goes through it, whose later moves the arrows
   * go on to. */
  const showPlayed = useCallback(
    (next: GameSnapshotDto) => {
      addPlayed(next.moves);
      const allMoves = lineThrough(
        notebookRef.current,
        next.moves,
        gameRef.current.allMoves,
      );
      showGame({
        ...next,
        allMoves,
        canRedo: allMoves.length > next.moves.length,
      });
      if (next.outcome !== null) setAutoPlaying(false);
    },
    [addPlayed, gameRef, notebookRef, setAutoPlaying, showGame],
  );

  const playMove = useCallback(
    (p: PointDto) =>
      moveBoard(
        () => client.playMove(gameRef.current.moves, p.x, p.y),
        showPlayed,
      ),
    [client, gameRef, moveBoard, showPlayed],
  );

  /** Shows the position after `ply` moves of `line`. The engine, if it plays,
   * goes on there: the auto-play effect starts its search on it. */
  const navigateTo = useCallback(
    async (line: PointDto[], ply: number) => {
      const clamped = Math.max(0, Math.min(line.length, ply));
      const moved = moveBoard(
        () => client.gameSnapshot(line, clamped),
        (next) => {
          if (autoPlayingRef.current) visitedRef.current = next;
          showGame(next);
        },
      );
      const going = { seq: seqRef.current, line, ply: clamped };
      navigationRef.current = going;
      await moved;
      if (navigationRef.current === going) navigationRef.current = null;
    },
    [client, moveBoard, seqRef, showGame],
  );

  /** The line the board is on and its place there: where the latest
   * navigation is going, if it is still on its way. */
  const boardLine = useCallback((): { line: PointDto[]; ply: number } => {
    const going = navigationRef.current;
    if (going?.seq === seqRef.current) return going;
    const { allMoves, ply } = gameRef.current;
    return { line: allMoves, ply };
  }, [gameRef, seqRef]);

  // --- Searches ---

  /** Keeps what a search found in the notebook. */
  const noteReport = useCallback(
    (record: SearchRecord, moves: PointDto[], report: EngineReportDto) => {
      if (report.kind === "engine") {
        record.engine = { name: report.name, version: report.version };
      } else if (report.kind === "root") {
        record.root = report.analysis;
      } else if (report.kind === "progress" || report.kind === "done") {
        const analysis = analysisOf(report.result, record.root, {
          engine: record.engine,
          elapsedMs: report.elapsedMs,
          limits: record.limits,
        });
        if (analysis !== null) addAnalysis(moves, analysis);
      }
    },
    [addAnalysis],
  );

  /** Plays `best`, found by `search`. A search that ends early (a mate
   * found) still takes its time: the move is played when the time is up, and
   * the search shown until then. */
  const playFound = useCallback(
    (search: Thinking, best: PointDto) => {
      const isCurrent = () => seqRef.current === search.seq;
      const finish = () => {
        movingRef.current = false;
        showThinking(null);
      };
      const play = async () => {
        if (!isCurrent()) return;
        try {
          const next = await client.playMove(search.moves, best.x, best.y);
          if (!isCurrent()) return;
          finish();
          showPlayed(next);
        } catch (err) {
          if (!isCurrent()) return;
          finish();
          setStatus(errorText(err));
        }
      };
      movingRef.current = true;
      const waitMs =
        search.timeMs === null
          ? 0
          : search.since + search.timeMs - performance.now();
      if (waitMs > 0) window.setTimeout(() => void play(), waitMs);
      else void play();
    },
    [client, movingRef, seqRef, setStatus, showPlayed, showThinking],
  );

  const handleReport = useCallback(
    (seq: number, report: EngineReportDto) => {
      const current = thinkingRef.current;
      if (current?.seq !== seq) return;
      const { engine, moves } = current;

      if (report.kind === "failed") {
        if (!current.onEnd) {
          setAnalyses((prev) => prev.filter((a) => a.engine !== engine));
        }
        showThinking(null);
        setStatus(report.error);
        current.onEnd?.({ error: report.error });
        return;
      }
      if (report.kind === "mate") {
        showThinking(null);
        current.onMate?.(report);
        return;
      }

      const record = recordRef.current;
      if (record?.seq === seq) noteReport(record, moves, report);
      if (current.onEnd) {
        if (report.kind !== "done") return;
        showThinking(null);
        current.onEnd({
          engine: record?.engine ?? { name: engine, version: null },
        });
        return;
      }
      const key = movesKey(moves);
      setAnalyses((prev) =>
        prev.map((a) =>
          a.engine === engine && a.movesKey === key ? withReport(a, report) : a,
        ),
      );

      if (report.kind !== "done") return;
      const plays =
        current.autoPlay &&
        !current.holdMove &&
        key === movesKey(gameRef.current.moves);
      const { best } = report.result;
      if (plays && best) {
        playFound(current, best);
        return;
      }
      if (plays) setStatus("The engine found no move");
      showThinking(null);
    },
    [gameRef, noteReport, playFound, setStatus, showThinking, thinkingRef],
  );

  /** Searches the position after `moves` with `player`'s engine, its results
   * going to `handleReport`. */
  const search = useCallback(
    async (
      moves: PointDto[],
      player: PlayerSettings,
      { maxNodes, timeMs }: { maxNodes: number; timeMs: number | null },
      how: Pick<Thinking, "autoPlay" | "holdMove" | "onEnd">,
    ) => {
      const engine = engineDisplayName(player);
      const seq = ++seqRef.current;
      recordRef.current = {
        seq,
        // Until the engine gives its own name and version.
        engine: { name: engine, version: null },
        limits: { timeMs, maxNodes: maxNodes > 0 ? maxNodes : null },
        root: undefined,
      };
      await runThinking(
        {
          seq,
          kind: "search",
          since: performance.now(),
          engine,
          turn: turnAt(moves.length),
          moves: [...moves],
          timeMs,
          ...how,
        },
        async () => {
          try {
            await client.startSearch(
              {
                moves,
                engineKind: player.engine,
                externalCommand: player.externalCommand,
                params: searchParams(player.params, engineParams),
                maxNodes,
                timeMs,
              },
              (report) => handleReport(seq, report),
            );
          } catch (err) {
            if (seqRef.current === seq) how.onEnd?.({ error: errorText(err) });
            throw err;
          }
        },
      );
    },
    [client, engineParams, handleReport, runThinking, seqRef],
  );

  /** Searches a position of the game's review, the board staying as it is. */
  const analyse = useCallback(
    (
      moves: PointDto[],
      player: PlayerSettings,
      timeMs: number,
      onEnd: (end: SearchEnd) => void,
    ) =>
      search(
        moves,
        player,
        { maxNodes: 0, timeMs },
        { autoPlay: false, holdMove: true, onEnd },
      ),
    [search],
  );

  /** Searches the board's position for the colour to move, in Auto mode. */
  const startSearch = useCallback(async () => {
    const g = gameRef.current;
    if (g.outcome !== null) return;
    const player = playerOf(players, g.turn);
    const engine = engineDisplayName(player);
    setAnalyses((prev) => [
      ...prev.filter((a) => a.engine !== engine),
      {
        movesKey: movesKey(g.moves),
        turn: g.turn,
        fourBlock: g.fourBlock,
        engine,
        multipv: multipvOn(player.params),
        root: null,
        rootMoves: [],
        iterations: [],
        done: null,
      },
    ]);

    await search(g.moves, player, playerLimits(player), {
      autoPlay: true,
      holdMove: analyzesOnly(player) || holdsMoveAt(g),
    });
  }, [gameRef, holdsMoveAt, players, search]);

  const startMateCall: StartMateCall = useCallback(
    async (query, moves, setup, onMate, deviation = false) => {
      const seq = ++seqRef.current;
      await runThinking(
        {
          seq,
          kind: "mate",
          since: performance.now(),
          engine: "quintet",
          turn: gameRef.current.turn,
          moves: [...moves],
          autoPlay: false,
          timeMs: null,
          holdMove: false,
          onMate,
          deviation,
        },
        () =>
          client.startMate({ moves, setup, query }, (report) =>
            handleReport(seq, report),
          ),
      );
    },
    [client, gameRef, handleReport, runThinking, seqRef],
  );

  // --- Auto mode ---

  const start = useCallback(() => {
    visitedRef.current = null;
    setAutoPlaying(true);
  }, [setAutoPlaying]);

  const stop = useCallback(() => {
    setAutoPlaying(false);
    if (thinkingRef.current?.autoPlay) void stopSearch();
  }, [setAutoPlaying, stopSearch, thinkingRef]);

  /** Whether the engine moves for `color` now. */
  const playsColor = (color: PlayerDto) =>
    autoPlaying && !playerOf(players, color).manual;

  const analysisHere = useCallback(
    (engine: string) =>
      analyses.find(
        (a) => a.engine === engine && a.movesKey === movesKey(game.moves),
      ),
    [analyses, game.moves],
  );

  // Settings changed while the engine runs: it stops, and starts again with
  // them. Before the effect below, which would play what the search with the
  // old ones found.
  const appliedPlayersRef = useRef(players);
  useEffect(() => {
    const applied = appliedPlayersRef.current;
    appliedPlayersRef.current = players;
    if (samePlayers(applied, players) || !autoPlayingRef.current) return;
    const searching = thinkingRef.current?.autoPlay ?? false;
    // On the way to another position, the next search has the new settings.
    if (movingRef.current && !searching) return;
    const g = gameRef.current;
    const { manual } = playerOf(players, g.turn);
    if (!searching && (manual || g.outcome !== null)) return;
    void moveBoard(
      async () => g,
      () => {
        // Without what was found here, the effect below searches again. A
        // colour switched to Manual only stops, and what was found stays.
        if (manual) return;
        const key = movesKey(g.moves);
        setAnalyses((prev) => prev.filter((a) => a.movesKey !== key));
      },
    );
  }, [gameRef, moveBoard, movingRef, players, thinkingRef]);

  // On the engine's turn, whenever idle: its move, or a search for it.
  useEffect(() => {
    // The move that ends a game stops the engine; an ended position only
    // passed by, on the way to others, has it wait.
    if (game.outcome !== null) return;
    if (!autoPlaying || !autoPlayingRef.current) return;
    if (thinking || thinkingRef.current || movingRef.current) return;
    const player = playerOf(players, game.turn);
    if (player.manual) return;

    // On the empty board the built-in engine opens at H8 at once, whatever
    // its time control: there is nothing to search. Not with moves to redo:
    // gone back to, it is analysed as any other position.
    if (game.allMoves.length === 0 && player.engine === "alphabeta") {
      void playMove(OPENING_MOVE);
      return;
    }
    const best = analysisHere(engineDisplayName(player))?.done?.result.best;
    if (!best) {
      void startSearch();
    } else if (!analyzesOnly(player) && !holdsMoveAt(game)) {
      void playMove(best);
    }
    // Without limits, or gone back to, the found move waits for Play now.
  }, [
    analysisHere,
    autoPlaying,
    game,
    holdsMoveAt,
    movingRef,
    playMove,
    players,
    startSearch,
    thinking,
    thinkingRef,
  ]);

  /** In Auto mode, the best move so far of the engine to move. */
  const playNowMove = useMemo(() => {
    if (!autoPlaying || game.outcome !== null) return null;
    const player = playerOf(players, game.turn);
    if (player.manual) return null;
    return bestSoFar(analysisHere(engineDisplayName(player)));
  }, [analysisHere, autoPlaying, game, players]);

  const currentAnalysis = useMemo(() => {
    const key = movesKey(game.moves);
    return analyses.filter((a) => a.movesKey === key).at(-1);
  }, [analyses, game.moves]);

  const forgetAnalyses = useCallback(() => setAnalyses([]), []);

  return {
    thinking,
    thinkingRef,
    movingRef,
    stopSearch,
    startMateCall,
    analyse,
    playMove,
    navigateTo,
    boardLine,
    autoPlaying,
    start,
    stop,
    playNowMove,
    /** A person may move on the board's position. */
    humanToMove: game.outcome === null && !playsColor(game.turn),
    /** The latest search on the board's position. */
    currentAnalysis,
    /** The latest search, on whatever position. */
    latestAnalysis: analyses.at(-1),
    forgetAnalyses,
  };
}

export type EngineState = ReturnType<typeof useEngine>;
