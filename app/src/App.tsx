import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_MATE_FORM,
  MatePanel,
  MateParams,
  mateParamsChanged,
  resetMateParams,
  mateQueryOf,
  type MateForm,
} from "@/components/analysis/MatePanel";
import { PositionSummary } from "@/components/analysis/PositionSummary";
import { MateBar } from "@/components/analysis/MateBar";
import { RootMovesTable } from "@/components/analysis/RootMovesTable";
import {
  BoardControls,
  type BoardSide,
  type MateLineView,
} from "@/components/board/BoardControls";
import { BoardView, type BoardColor } from "@/components/board/BoardView";
import { DatabaseMenu } from "@/components/database/DatabaseMenu";
import { PresetBar } from "@/components/settings/PresetBar";
import {
  PasteMovesDialog,
  PickGameDialog,
} from "@/components/file/FileDialogs";
import {
  ANIMATION_LAST_FRAME_HOLD,
  AnimationDialog,
  type AnimationRequest,
  type AnimationSource,
} from "@/components/file/AnimationDialog";
import { NotebookPanel } from "@/components/notebook/NotebookPanel";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DatabasePanel,
  type DatabaseView,
  resultText,
} from "@/components/database/DatabasePanel";
import { useDatabase } from "@/components/database/useDatabase";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getEngineClient } from "@/engine";
import {
  boardPresetOf,
  computeOverlayContent,
  databaseMarks,
  engineDisplayName,
  mateFinishSegments,
  mateKey,
  mateLineKey,
  mateLineSetup,
  movesKey,
  pointToNotation,
  type AnalysisState,
  type BoardOverlay,
  type EngineParamDto,
  type EngineReportDto,
  type ExtraStoneDto,
  type GameSnapshotDto,
  type SetupDto,
  type MateLine,
  playerFromPreset,
  playerLimits,
  type PlayerSettings,
  type MateQueryDto,
  type MateRun,
  type PlayerDto,
  type PointDto,
  type PresetDto,
  type DatabaseGameDto,
  type DatabaseGameRowDto,
  type RecordDto,
  resultWinRate,
  type SearchResultDto,
  shownPresets,
} from "@/engine/types";
import { boardAnimation, stonesOf } from "@/lib/board-animation";
import { downloadBlob, svgToPng } from "@/lib/image";
import { useMediaQuery } from "@/lib/use-media-query";
import { TABS, type TabId } from "@/lib/tabs";
import { cn } from "@/lib/utils";

interface ThinkingState {
  seq: number;
  /** A search by an engine, or a direct call of quintet's mate solver. */
  kind: "search" | "mate";
  since: number;
  engine: string;
  ply: number;
  turn: PlayerDto;
  moves: PointDto[];
  autoPlay: boolean;
  /** The search's time limit, or `null` for none. */
  timeMs: number | null;
  /** In Auto mode, a move found before the search is stopped is not played:
   * the player has no limits (`analyze`). */
  holdMove: boolean;
  /** A mate call's answer goes here. */
  onMate?: (report: Extract<EngineReportDto, { kind: "mate" }>) => void;
  /** A mate call in Mate mode, after the defender left the mate line: the
   * defender's move stays on the board until the answer comes. */
  deviation?: boolean;
}

const EMPTY_GAME: GameSnapshotDto = {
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

const DEFAULT_EXTERNAL_COMMAND = "";

/** The name a game from no file is saved under. */
const DEFAULT_GAME_FILE = "quintet-game.txt";

/** Until the presets arrive: the "analyze" preset's numbers. */
const INITIAL_PLAYER: PlayerSettings = {
  engine: "alphabeta",
  externalCommand: DEFAULT_EXTERNAL_COMMAND,
  turnMs: 0,
  fraction: 0.9,
  maxNodes: 0,
  timePreset: "analyze",
  params: { multipv: 225 },
};

/** H8, the centre: the built-in engine's first move on the empty board. */
const OPENING_MOVE: PointDto = { x: 7, y: 7 };

function sideIndex(turn: "black" | "white"): 0 | 1 {
  return turn === "black" ? 0 : 1;
}

/** A player without a time limit or node cap (`analyze`): its search runs
 * until stopped, so one that ends by itself (a mate found) is not played in
 * Auto mode; the move waits for Play now. */
function analyzesOnly(s: PlayerSettings): boolean {
  const { maxNodes, timeMs } = playerLimits(s);
  return timeMs === null && maxNodes === 0;
}

/** How far above the board's bottom edge toasts sit. */
const TOAST_INSET = 16;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function samePoint(a: PointDto, b: PointDto): boolean {
  return a.x === b.x && a.y === b.y;
}

type NavKind = "first" | "undo" | "redo" | "last";

export function App() {
  const client = useMemo(() => getEngineClient(), []);

  const [game, setGame] = useState<GameSnapshotDto>(EMPTY_GAME);
  const [presets, setPresets] = useState<PresetDto[]>([]);
  const [engineParams, setEngineParams] = useState<EngineParamDto[]>([]);
  const [players, setPlayers] = useState<[PlayerSettings, PlayerSettings]>([
    INITIAL_PLAYER,
    INITIAL_PLAYER,
  ]);
  const [tab, setTab] = useState<TabId>("notebook");
  /** The per-colour settings, opened by "Custom" in the time control menu. */
  const [settingsOpen, setSettingsOpen] = useState(false);
  const portrait = useMediaQuery("(orientation: portrait)");
  /** The candidate hovered in the Engine tab. */
  const [candidateFocus, setCandidateFocus] = useState<PointDto | null>(null);
  /** The board point under the cursor: its row in the candidate table is
   * pointed out. */
  const [boardHover, setBoardHover] = useState<PointDto | null>(null);
  const [enginePlays, setEnginePlaysState] = useState<[boolean, boolean]>([
    false,
    false,
  ]);
  const [thinking, setThinking] = useState<ThinkingState | null>(null);
  const [thinkingElapsedSec, setThinkingElapsedSec] = useState<number | null>(
    null,
  );
  const [analyses, setAnalyses] = useState<AnalysisState[]>([]);
  /** The latest quintet call of the Mate tab. */
  const [mateRun, setMateRun] = useState<MateRun | null>(null);
  /** The mates found, by their base (its moves and stones added) and
   * attacker (`mateLineKey`): Mate mode comes back on a base and attacker
   * that has one. */
  const [mateLines, setMateLines] = useState<Record<string, MateLine>>({});
  /** The mate line Mate mode walks; `null` outside Mate mode. */
  const [mateLine, setMateLineState] = useState<MateLine | null>(null);
  const mateLineRef = useRef<MateLine | null>(null);
  /** Leaving Mate mode, until the board is given back. */
  const mateExitingRef = useRef(false);
  /** Mate mode: the board and the arrows walk the mate line from its base. */
  const [mateMode, setMateModeState] = useState(false);
  const mateModeRef = useRef(false);
  /** The game as it was on entering Mate mode, its moves and the board's
   * place in them, given back on leaving it: what the board did in Mate mode
   * is undone. */
  const mateReturnRef = useRef<{ moves: PointDto[]; ply: number } | null>(
    null,
  );
  const [mateForm, setMateForm] = useState<MateForm>(DEFAULT_MATE_FORM);
  /** Stones added in the Mate tab, outside the moves: one set, kept apart
   * from the game. In the Mate tab they are on the board, over whatever
   * position it shows, and the board's snapshots, Solve and Mate mode go by
   * them; while there are any, the board's moves stay as they are. Other
   * tabs show the game without them. */
  const [extraStones, setExtraStonesState] = useState<ExtraStoneDto[]>([]);
  const extraStonesRef = useRef<ExtraStoneDto[]>([]);
  /** The game as it was before the stones added were put on the board, its
   * moves and the board's place in them: given back when they are taken
   * off (the last one cleared, or the Mate tab left). `null` while they are
   * not on the board. */
  const editReturnRef = useRef<{ moves: PointDto[]; ply: number } | null>(
    null,
  );
  /** The latest edit of the added stones: an older one's snapshot is let
   * go. */
  const editSeqRef = useRef(0);
  /** The colour a click on the board adds, outside Mate mode; `null` when
   * clicks play moves. */
  const [placing, setPlacing] = useState<PlayerDto | null>(null);
  /** How Mate mode shows the mate on the board. */
  const [mateLineView, setMateLineView] = useState<MateLineView>("fromOne");
  /** The Mate tab shows the solver's parameters under its top row. */
  const [showMateParams, setShowMateParams] = useState(false);
  const [evalHistory, setEvalHistory] = useState<Record<string, number>>({});
  const [overlay, setOverlay] = useState<BoardOverlay>("eval");
  const [showNumbers, setShowNumbers] = useState(true);
  const [showForbiddens, setShowForbiddens] = useState(true);
  const [boardColor, setBoardColor] = useState<BoardColor>("kaya");
  const [boardSide, setBoardSide] = useState<BoardSide>("left");
  const [status, setStatus] = useState("");
  const [movesText, setMovesText] = useState("");
  const [records, setRecords] = useState<RecordDto[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  /** The moves Save animation offers, while its dialog is open. */
  const [animationSource, setAnimationSource] =
    useState<AnimationSource | null>(null);
  /** The game's file: the path it was opened from or saved to, or its name
   * off the desktop app; null for a game from no file. */
  const [gameFile, setGameFile] = useState<string | null>(null);
  /** The moves as last opened, saved or reset: Save is off while the game
   * is still these, and Reset goes back to them for a game of a file. */
  const [savedMoves, setSavedMoves] = useState<PointDto[]>([]);
  /** The file the game being loaded comes from, taken by `loadRecord`: null
   * for a game from no file (pasted, from the database, …). */
  const loadingFileRef = useRef<string | null>(null);
  /** The browser's file picker, for Open off the desktop app. */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const databaseInputRef = useRef<HTMLInputElement>(null);
  /** A game found, shown over the board until it is opened or let go. */
  const [databasePreview, setDatabasePreview] =
    useState<DatabaseGameDto | null>(null);
  const databasePreviewSeq = useRef(0);
  const databasePreviewRef = useRef(false);
  databasePreviewRef.current = databasePreview !== null;
  const closeDatabasePreview = useCallback(() => {
    databasePreviewSeq.current++;
    setDatabasePreview(null);
  }, []);
  /** The moves played next, on the board in the Database tab. */
  const [showDatabaseMarks, setShowDatabaseMarks] = useState(true);
  const [databaseView, setDatabaseView] = useState<DatabaseView>("games");
  /** Whether the Database tab shows its detailed search conditions. */
  const [databaseConditions, setDatabaseConditions] = useState(false);

  /** Wraps the board, whose SVG Screenshot renders. */
  const boardRef = useRef<HTMLDivElement>(null);
  /** Where the board is in the viewport: toasts show over it, centered,
   * just above its bottom edge. */
  const [boardBox, setBoardBox] = useState<{
    centerX: number;
    bottomGap: number;
  } | null>(null);
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const rect = board.getBoundingClientRect();
      setBoardBox({
        centerX: rect.left + rect.width / 2,
        bottomGap: window.innerHeight - rect.bottom,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    window.addEventListener("resize", measure);
    // A scrolled container (or page) may move the board.
    window.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, []);
  const searchSeqRef = useRef(0);
  const inFlightMoveRef = useRef(false);
  const enginePlaysRef = useRef<[boolean, boolean]>([false, false]);
  const thinkingRef = useRef<ThinkingState | null>(null);
  const gameRef = useRef<GameSnapshotDto>(game);
  gameRef.current = game;

  const setMateLine = useCallback((line: MateLine | null) => {
    mateLineRef.current = line;
    setMateLineState(line);
  }, []);
  const setMateMode = useCallback((on: boolean) => {
    mateModeRef.current = on;
    setMateModeState(on);
  }, []);
  const setExtraStones = useCallback((extra: ExtraStoneDto[]) => {
    extraStonesRef.current = extra;
    setExtraStonesState(extra);
  }, []);
  /** A game loaded or reset takes the board's place: the stones added are
   * no longer on it, and are put on the new position from the effect
   * below while in the Mate tab. */
  const forgetExtraStonesBoard = useCallback(() => {
    editSeqRef.current++;
    editReturnRef.current = null;
  }, []);

  const setEnginePlays = useCallback(
    (
      next:
        | [boolean, boolean]
        | ((prev: [boolean, boolean]) => [boolean, boolean]),
    ) => {
      setEnginePlaysState((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        enginePlaysRef.current = resolved;
        return resolved;
      });
    },
    [],
  );

  // Tick elapsed timer while thinking.
  useEffect(() => {
    if (!thinking) {
      setThinkingElapsedSec(null);
      return;
    }
    const update = () =>
      setThinkingElapsedSec((performance.now() - thinking.since) / 1000);
    update();
    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [thinking]);

  const stopSearch = useCallback(async () => {
    searchSeqRef.current += 1;
    inFlightMoveRef.current = false;
    thinkingRef.current = null;
    setThinking(null);
    await client.stopSearch();
  }, [client]);

  const stopAutoPlay = useCallback(() => {
    enginePlaysRef.current = [false, false];
    setEnginePlaysState([false, false]);
    if (thinkingRef.current?.autoPlay) {
      void stopSearch();
    }
  }, [stopSearch]);

  const applyPlayMove = useCallback(
    async (p: PointDto) => {
      // Mark the move in flight before the stop yields: stopping clears
      // `thinking`, and the auto-play effect must not start a search on the
      // old position in the render that follows.
      const stopping = stopSearch();
      inFlightMoveRef.current = true;
      const seq = searchSeqRef.current;
      await stopping;
      try {
        const next = await client.playMove(gameRef.current.moves, p.x, p.y);
        if (searchSeqRef.current === seq) {
          gameRef.current = next;
          setGame(next);
          setStatus("");
        }
      } catch (err) {
        if (searchSeqRef.current === seq) {
          setStatus(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (searchSeqRef.current === seq) {
          inFlightMoveRef.current = false;
        }
      }
    },
    [client, stopSearch],
  );

  const navigateToPly = useCallback(
    async (targetPly: number) => {
      stopAutoPlay();
      await stopSearch();
      const clamped = Math.max(
        0,
        Math.min(gameRef.current.allMoves.length, targetPly),
      );
      try {
        const next = await client.gameSnapshot(
          gameRef.current.allMoves,
          clamped,
        );
        gameRef.current = next;
        setGame(next);
        setStatus("");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : String(err));
      }
    },
    [client, stopAutoPlay, stopSearch],
  );

  const handleReport = useCallback(
    (seq: number, report: EngineReportDto) => {
      const currentThinking = thinkingRef.current;
      if (!currentThinking || currentThinking.seq !== seq) return;
      const { ply, engine, moves } = currentThinking;

      if (report.kind === "failed") {
        setAnalyses((prev) => prev.filter((a) => a.engine !== engine));
        thinkingRef.current = null;
        setThinking(null);
        setStatus(report.error);
        return;
      }

      if (report.kind === "mate") {
        thinkingRef.current = null;
        setThinking(null);
        currentThinking.onMate?.(report);
        return;
      }

      const recordEval = (result: SearchResultDto, a: AnalysisState) => {
        const winRate = resultWinRate(result, a.root?.analysis);
        if (winRate === null) return;
        const turn = a.turn;
        const black = turn === "black" ? winRate : 1 - winRate;
        setEvalHistory((prev) => ({ ...prev, [movesKey(moves)]: black }));
      };

      setAnalyses((prev) =>
        prev.map((a) => {
          if (a.engine !== engine || a.ply !== ply) return a;
          switch (report.kind) {
            case "root":
              return {
                ...a,
                root: {
                  analysis: report.analysis,
                  elapsedMs: report.elapsedMs,
                },
              };
            case "rootMoves":
              return { ...a, rootMoves: report.moves };
            case "progress":
              recordEval(report.result, a);
              return {
                ...a,
                iterations: [
                  ...a.iterations,
                  { result: report.result, elapsedMs: report.elapsedMs },
                ],
              };
            case "done":
              recordEval(report.result, a);
              return {
                ...a,
                done: { result: report.result, elapsedMs: report.elapsedMs },
              };
            default:
              return a;
          }
        }),
      );

      if (report.kind === "done") {
        if (
          currentThinking.autoPlay &&
          ply === gameRef.current.ply &&
          !currentThinking.holdMove
        ) {
          const best = report.result.best;
          if (best) {
            inFlightMoveRef.current = true;
            const play = () => {
              if (searchSeqRef.current !== seq) return;
              void client
                .playMove(moves, best.x, best.y)
                .then((next) => {
                  if (searchSeqRef.current !== seq) return;
                  gameRef.current = next;
                  inFlightMoveRef.current = false;
                  thinkingRef.current = null;
                  setGame(next);
                  setThinking(null);
                  setStatus("");
                })
                .catch((err) => {
                  if (searchSeqRef.current !== seq) return;
                  inFlightMoveRef.current = false;
                  thinkingRef.current = null;
                  setThinking(null);
                  setStatus(err instanceof Error ? err.message : String(err));
                });
            };
            // A search that ends early (a mate found) still takes its time:
            // the move is played when the time is up.
            const waitMs =
              currentThinking.timeMs === null
                ? 0
                : currentThinking.since +
                  currentThinking.timeMs -
                  performance.now();
            if (waitMs > 0) {
              window.setTimeout(play, waitMs);
            } else {
              play();
            }
            return;
          }
          setStatus("engine found no move");
        }
        thinkingRef.current = null;
        setThinking(null);
      }
    },
    [client],
  );

  const startSearch = useCallback(
    async (autoPlay: boolean) => {
      const g = gameRef.current;
      if (g.outcome !== null) return;
      const player = players[sideIndex(g.turn)];
      const name = engineDisplayName(player);
      const { maxNodes, timeMs } = playerLimits(player);

      const seq = ++searchSeqRef.current;
      const nextThinking: ThinkingState = {
        seq,
        kind: "search",
        since: performance.now(),
        engine: name,
        ply: g.ply,
        turn: g.turn,
        moves: [...g.moves],
        autoPlay,
        timeMs,
        holdMove: analyzesOnly(player),
      };
      thinkingRef.current = nextThinking;
      setThinking(nextThinking);

      setAnalyses((prev) => [
        ...prev.filter((a) => a.engine !== name),
        {
          ply: g.ply,
          turn: g.turn,
          engine: name,
          multipv: (player.params.multipv ?? 0) > 1,
          root: null,
          rootMoves: [],
          iterations: [],
          done: null,
        },
      ]);

      try {
        await client.startSearch(
          {
            moves: g.moves,
            engineKind: player.engine,
            externalCommand: player.externalCommand,
            params: player.params,
            maxNodes,
            timeMs,
          },
          (report) => handleReport(seq, report),
        );
      } catch (err) {
        if (thinkingRef.current?.seq === seq) {
          thinkingRef.current = null;
          setThinking(null);
          setStatus(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [client, handleReport, players],
  );

  /** Asks quintet `query` on the board's position, or on the position after
   * `moves` (with `setup`) when given; the answer goes to `onMate`. */
  const startMateCall = useCallback(
    async (
      query: MateQueryDto,
      onMate: NonNullable<ThinkingState["onMate"]>,
      deviation = false,
      moves?: PointDto[],
      setup?: SetupDto,
    ) => {
      const g = gameRef.current;
      if (moves === undefined && g.outcome !== null) return;
      const asked = moves ?? g.moves;
      const seq = ++searchSeqRef.current;
      const nextThinking: ThinkingState = {
        seq,
        kind: "mate",
        since: performance.now(),
        engine: "quintet",
        ply: g.ply,
        turn: g.turn,
        moves: [...asked],
        autoPlay: false,
        timeMs: null,
        holdMove: false,
        onMate,
        deviation,
      };
      thinkingRef.current = nextThinking;
      setThinking(nextThinking);
      try {
        await client.startMate(
          {
            moves: asked,
            setup: setup ?? { stones: extraStonesRef.current },
            query,
          },
          (report) => handleReport(seq, report),
        );
      } catch (err) {
        if (thinkingRef.current?.seq === seq) {
          thinkingRef.current = null;
          setThinking(null);
          setStatus(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [client, handleReport],
  );

  /** Puts the mate line on the board, `step` moves past its base. */
  const mateGoto = useCallback(
    async (line: MateLine, step: number) => {
      await stopSearch();
      try {
        const next = await client.gameSnapshot(
          [...line.baseMoves, ...line.path],
          line.baseMoves.length + step,
          mateLineSetup(line),
        );
        gameRef.current = next;
        setGame(next);
        setStatus("");
      } catch (err) {
        setStatus(errorText(err));
      }
    },
    [client, stopSearch],
  );

  const enterMateMode = useCallback(
    (line: MateLine) => {
      if (mateModeRef.current) return;
      mateReturnRef.current = {
        moves: [...gameRef.current.allMoves],
        ply: gameRef.current.moves.length,
      };
      setMateLine(line);
      setMateMode(true);
      setPlacing(null);
      void mateGoto(line, 0);
    },
    [mateGoto, setMateLine, setMateMode],
  );

  /** Back to Default mode: the board gets back the game it had on entering
   * Mate mode, at the same move, whatever was done in Mate mode. */
  const exitMateMode = useCallback(
    async () => {
      if (!mateModeRef.current) return;
      mateExitingRef.current = true;
      setMateMode(false);
      setMateLine(null);
      const saved = mateReturnRef.current;
      mateReturnRef.current = null;
      try {
        if (thinkingRef.current?.kind === "mate") await stopSearch();
        if (!saved) return;
        const next = await client.gameSnapshot(saved.moves, saved.ply, {
          stones: extraStonesRef.current,
        });
        gameRef.current = next;
        mateExitingRef.current = false;
        setGame(next);
        setStatus("");
      } catch (err) {
        setStatus(errorText(err));
      } finally {
        mateExitingRef.current = false;
      }
    },
    [client, setMateLine, setMateMode, stopSearch],
  );

  /** A move on the board in Mate mode: on the mate line, it walks the line.
   * Off it, the solver is asked for the mate that follows the defender's
   * move, or that starts with the attacker's; the line is updated from there
   * when there is one, and the move taken back when there is none. */
  const playInMateMode = useCallback(
    async (p: PointDto) => {
      const line = mateLineRef.current;
      if (!line || thinkingRef.current) return;
      const base = line.baseMoves.length;
      const step = gameRef.current.moves.length - base;
      if (step < 0) return;
      const expected = line.path[step];
      if (expected && samePoint(expected, p)) {
        await mateGoto(line, step + 1);
        return;
      }
      const attacking = step % 2 === 0;
      const before = [...gameRef.current.moves];
      let next: GameSnapshotDto;
      try {
        next = await client.playMove(
          gameRef.current.moves,
          p.x,
          p.y,
          mateLineSetup(line),
        );
      } catch (err) {
        setStatus(errorText(err));
        return;
      }
      if (mateLineRef.current !== line || !mateModeRef.current) return;
      gameRef.current = next;
      setGame(next);
      setStatus("");
      // The attacker's move: the mates that start with it, on the position
      // before it. The defender's: any mate after it.
      const query: MateQueryDto = {
        ...line.run.query,
        first: attacking ? p : null,
      };
      void startMateCall(
        query,
        (report) => {
          if (mateLineRef.current !== line || !mateModeRef.current) return;
          if (report.answer.status === "found") {
            const rest = attacking
              ? report.answer.path
              : [p, ...report.answer.path];
            const updated: MateLine = {
              ...line,
              path: [...line.path.slice(0, step), ...rest],
              end: report.answer.end,
            };
            setMateLine(updated);
            setMateLines((lines) => ({
              ...lines,
              [mateLineKey(line.run.movesKey, line.run.query.attacker)]:
                updated,
            }));
            void mateGoto(updated, step + 1);
          } else {
            toast.error(
              attacking ? "No mate starts with the move" : "No mate found after the move",
              {
                description:
                  report.answer.status === "unknown"
                    ? "The budget ran out; the move is taken back"
                    : "The move is taken back",
              },
            );
            void mateGoto(line, step);
          }
        },
        true,
        attacking ? before : undefined,
        mateLineSetup(line),
      );
    },
    [client, mateGoto, setMateLine, startMateCall],
  );

  /** Solve in the Mate tab: a mate found is kept for this position and
   * attacker, with the stones added, and Mate mode starts on it while they
   * are still the Mate tab's. */
  const solveMate = useCallback(
    (query: MateQueryDto) => {
      const g = gameRef.current;
      const moves = [...g.moves];
      const extra = [...extraStonesRef.current];
      const key = mateKey(moves, extra);
      void startMateCall(query, (report) => {
        const run: MateRun = {
          movesKey: key,
          ply: g.ply,
          turn: g.turn,
          query: report.query,
          answer: report.answer,
          nodes: report.nodes,
          elapsedMs: report.elapsedMs,
        };
        setMateRun(run);
        if (report.answer.status === "found") {
          const line: MateLine = {
            run,
            baseMoves: moves,
            extra,
            path: report.answer.path,
            end: report.answer.end,
          };
          // Mate mode starts on it from the effect below, on this position
          // and attacker.
          setMateLines((lines) => ({
            ...lines,
            [mateLineKey(key, report.query.attacker)]: line,
          }));
        }
      });
    },
    [startMateCall],
  );

  /** Sets the stones added to the position, the board then showing the
   * game's position with them; with none left, the game back as it was
   * before the first. */
  const editExtraStones = useCallback(
    async (next: ExtraStoneDto[]) => {
      if (extraStonesRef.current.length === 0 && next.length === 0) {
        if (editReturnRef.current === null) return;
      }
      if (editReturnRef.current === null) {
        const g = gameRef.current;
        editReturnRef.current = { moves: [...g.allMoves], ply: g.ply };
      }
      const saved = editReturnRef.current;
      const seq = ++editSeqRef.current;
      setExtraStones(next);
      try {
        const snapshot =
          next.length === 0
            ? await client.gameSnapshot(saved.moves, saved.ply)
            : await client.gameSnapshot(
                saved.moves.slice(0, saved.ply),
                saved.ply,
                { stones: next },
              );
        if (seq !== editSeqRef.current) return;
        gameRef.current = snapshot;
        setGame(snapshot);
        setStatus("");
        if (next.length === 0) editReturnRef.current = null;
      } catch (err) {
        if (seq === editSeqRef.current) setStatus(errorText(err));
      }
    },
    [client, setExtraStones],
  );

  /** Takes the stones added off the board, the game back as it was, while
   * keeping them for the Mate tab's return. */
  const takeExtraStonesOff = useCallback(async () => {
    const saved = editReturnRef.current;
    if (saved === null) return;
    const seq = ++editSeqRef.current;
    try {
      const snapshot = await client.gameSnapshot(saved.moves, saved.ply);
      if (seq !== editSeqRef.current) return;
      gameRef.current = snapshot;
      editReturnRef.current = null;
      setGame(snapshot);
      setStatus("");
    } catch (err) {
      if (seq === editSeqRef.current) setStatus(errorText(err));
    }
  }, [client]);

  /** A click on the board while adding stones of `color`: a stone of that
   * colour on an empty point, or taken away from where one was added; on a
   * stone added of the other colour, that colour. */
  const placeExtraStone = useCallback(
    (p: PointDto, color: PlayerDto) => {
      const current = extraStonesRef.current;
      const at = current.find((s) => samePoint(s.point, p));
      if (at) {
        const rest = current.filter((s) => s !== at);
        void editExtraStones(
          at.player === color ? rest : [...rest, { point: p, player: color }],
        );
        return;
      }
      if (gameRef.current.stones.some((s) => samePoint(s.point, p))) return;
      void editExtraStones([...current, { point: p, player: color }]);
    },
    [editExtraStones],
  );

  /** The arrows (and their keys): the game's moves, or in Mate mode the mate
   * line from its base. While stones are added outside Mate mode, none. */
  const navigate = useCallback(
    (kind: NavKind): boolean => {
      const line = mateLineRef.current;
      if (mateModeRef.current && line) {
        const step = gameRef.current.moves.length - line.baseMoves.length;
        const deviating = thinkingRef.current?.deviation === true;
        const target =
          kind === "first"
            ? 0
            : kind === "undo"
              ? step - 1
              : kind === "redo"
                ? step + 1
                : line.path.length;
        if (target < 0 || target > line.path.length || target === step) {
          return false;
        }
        // While the solver answers, the board can only go back.
        if (deviating && target >= step) return false;
        void mateGoto(line, target);
        return true;
      }
      if (editReturnRef.current !== null) return false;
      const g = gameRef.current;
      if ((kind === "first" || kind === "undo") && !g.canUndo) return false;
      if ((kind === "redo" || kind === "last") && !g.canRedo) return false;
      void navigateToPly(
        kind === "first"
          ? 0
          : kind === "undo"
            ? g.ply - 1
            : kind === "redo"
              ? g.ply + 1
              : g.allMoves.length,
      );
      return true;
    },
    [mateGoto, navigateToPly],
  );

  /** Loads a game, shown at `ply` (else its end). */
  const loadRecord = useCallback(
    async (rec: RecordDto, ply?: number) => {
      const file = loadingFileRef.current;
      loadingFileRef.current = null;
      stopAutoPlay();
      await stopSearch();
      try {
        const next = await client.gameSnapshot(rec.moves, ply ?? rec.moves.length);
        gameRef.current = next;
        setGame(next);
        setGameFile(file);
        if (file !== null) setSavedMoves(next.allMoves);
        setAnalyses([]);
        setMateRun(null);
        setMateLine(null);
        setMateLines({});
        setMateMode(false);
        mateReturnRef.current = null;
        forgetExtraStonesBoard();
        setStatus(
          next.ply === next.allMoves.length
            ? `loaded ${next.ply} moves (${rec.label})`
            : `loaded ${next.allMoves.length} moves, at move ${next.ply} (${rec.label})`,
        );
        return next;
      } catch (err) {
        setStatus(
          `cannot load ${rec.label}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    },
    [
      client,
      forgetExtraStonesBoard,
      setMateLine,
      setMateMode,
      stopAutoPlay,
      stopSearch,
    ],
  );

  /** Loads the game in `text`; with several games, offers them to pick
   * from and gives `"pick"`. */
  const loadText = useCallback(
    async (text: string): Promise<GameSnapshotDto | "pick" | null> => {
      const parsed = await client.parseRecords(text);
      if (parsed.length === 0) {
        if (text.trim() === "") {
          return loadRecord({ label: "empty board", moves: [] });
        }
        setStatus("cannot load: no moves found");
        return null;
      }
      if (parsed.length === 1) {
        setRecords([]);
        return loadRecord(parsed[0]);
      }
      setRecords(parsed);
      return "pick";
    },
    [client, loadRecord],
  );

  /** Loads the game in a file's text, the game then being that file's. */
  const loadFileText = useCallback(
    (text: string, file: string) => {
      loadingFileRef.current = file;
      return loadText(text);
    },
    [loadText],
  );

  // Initial load: presets + CLI / URL startup options.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [loadedPresets, loadedParams, startup] = await Promise.all([
          client.listPresets().then(shownPresets),
          client.listEngineParams(),
          client.getStartupArgs(),
        ]);
        if (cancelled) return;
        setPresets(loadedPresets);
        setEngineParams(loadedParams);
        let activePreset = loadedPresets[0] ?? null;
        if (startup.preset) {
          const found = loadedPresets.find((p) => p.name === startup.preset);
          if (found) activePreset = found;
        }
        if (activePreset) {
          const player = playerFromPreset(
            activePreset,
            startup.external ?? DEFAULT_EXTERNAL_COMMAND,
          );
          if (startup.external) player.engine = "external";
          setPlayers([player, { ...player }]);
        }

        if (startup.overlay) {
          const valid: BoardOverlay[] = [
            "none",
            "eval",
            "pv",
            "candidates",
          ];
          if (valid.includes(startup.overlay as BoardOverlay)) {
            setOverlay(startup.overlay as BoardOverlay);
          }
        }

        if (startup.moves) {
          setMovesText(startup.moves);
          await loadText(startup.moves);
        } else if (startup.open && client.openFile) {
          const content = await client.openFile(startup.open);
          await loadFileText(content, startup.open);
        }
      } catch (err) {
        if (!cancelled) {
          setStatus(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Advance engine auto-play whenever idle and it's an engine-controlled side's turn.
  useEffect(() => {
    if (game.outcome !== null) {
      if (enginePlays[0] || enginePlays[1]) {
        setEnginePlays([false, false]);
      }
      return;
    }
    const sideIdx = sideIndex(game.turn);
    if (
      !thinking &&
      !thinkingRef.current &&
      !inFlightMoveRef.current &&
      enginePlays[sideIdx] &&
      enginePlaysRef.current[sideIdx] &&
      !players[sideIdx].manual
    ) {
      // On the empty board the built-in engine opens at H8 at once, whatever
      // its time control: there is nothing to search.
      if (game.moves.length === 0 && players[sideIdx].engine === "alphabeta") {
        void applyPlayMove(OPENING_MOVE);
        return;
      }
      const name = engineDisplayName(players[sideIdx]);
      const existing = analyses.find(
        (a) => a.engine === name && a.ply === game.ply,
      );
      const best = existing?.done?.result.best;
      if (best) {
        // Without limits the found move waits for Play now.
        if (!analyzesOnly(players[sideIdx])) void applyPlayMove(best);
      } else {
        void startSearch(true);
      }
    }
  }, [
    analyses,
    applyPlayMove,
    enginePlays,
    game,
    players,
    setEnginePlays,
    startSearch,
    thinking,
  ]);

  // A colour switched to Manual while the engine searches for it: stop.
  useEffect(() => {
    const t = thinkingRef.current;
    if (t?.autoPlay && players[sideIndex(t.turn)].manual) {
      void stopSearch();
    }
  }, [players, stopSearch]);

  // Keyboard navigation shortcuts.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      // A game found is shown over the board: the board stays as it is.
      if (databasePreviewRef.current) {
        if (e.key === "Escape") closeDatabasePreview();
        return;
      }
      const kind: NavKind | null =
        e.key === "ArrowLeft"
          ? "undo"
          : e.key === "ArrowRight"
            ? "redo"
            : e.key === "Home"
              ? "first"
              : e.key === "End"
                ? "last"
                : null;
      if (kind !== null && navigate(kind)) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, closeDatabasePreview]);

  const currentAnalysis = useMemo(
    () => [...analyses].reverse().find((a) => a.ply === game.ply),
    [analyses, game.ply],
  );

  const currentKey = movesKey(game.moves);
  /** The Mate tab's key of the board's position: with the stones added. */
  const currentMateKey = mateKey(game.moves, extraStones);
  /** Stones are added outside Mate mode: the board's moves stay. */
  const editingPosition =
    tab === "mate" && !mateMode && extraStones.length > 0;
  /** Outside Mate mode, the attacker the Mate tab asks for. */
  const mateAttacker: PlayerDto =
    mateForm.attacker === "auto" ? game.turn : mateForm.attacker;
  const database = useDatabase(
    client,
    game.moves,
    currentKey,
    tab === "database",
    () => databaseInputRef.current?.click(),
  );
  /** On the Database tab, the moves played next in the board's position. */
  const databaseMarkList = useMemo(
    () =>
      showDatabaseMarks &&
      database.filters.usePosition &&
      database.result !== null &&
      database.resultKey === currentKey
        ? databaseMarks(database.result.nextMoves, game.turn)
        : [],
    [
      showDatabaseMarks,
      database.filters.usePosition,
      database.result,
      database.resultKey,
      currentKey,
      game.turn,
    ],
  );
  /** On the Database tab, the next move played most in the board's
   * position: what the toolbar's Play plays. */
  const databaseMostPlayed =
    database.filters.usePosition &&
    database.result !== null &&
    database.resultKey === currentKey
      ? (database.result.nextMoves[0]?.point ?? null)
      : null;
  /** In Mate mode, the moves the board has gone past the base, and whether
   * the solver is answering a defender's move off the line. */
  const mateStep =
    mateMode && mateLine
      ? game.moves.length - mateLine.baseMoves.length
      : null;
  const mateDeviating = mateMode && thinking?.deviation === true;
  /** Outside Mate mode, the Mate tab shows a mate found on the board's
   * position that is no mate line. */
  const shownMateRun =
    tab === "mate" &&
    !mateMode &&
    mateRun?.movesKey === currentMateKey &&
    mateRun.query.attacker === mateAttacker
      ? mateRun
      : undefined;
  /** In Mate mode on a mate of an attacker not to move on its base, the
   * pass after the base: one more in the moves' numbers. */
  const linePass =
    mateMode &&
    mateLine !== null &&
    mateLine.run.query.attacker !== mateLine.run.turn
      ? 1
      : 0;
  /** In Mate mode with the mate numbered from 1: the plies before its
   * first move, off the numbers of its moves. */
  const mateNumberShift =
    mateMode && mateLine !== null && mateLineView === "fromOne"
      ? mateLine.baseMoves.length + linePass
      : 0;
  /** The board's stones as numbered: with the mate numbered from 1, the
   * game's own moves have none. */
  const boardStones = useMemo(() => {
    if (mateNumberShift === 0 || mateLine === null) return game.stones;
    const base = mateLine.baseMoves.length;
    return game.stones.map((s) => ({
      ...s,
      moveNumber: s.moveNumber <= base ? 0 : s.moveNumber - mateNumberShift,
    }));
  }, [game.stones, mateLine, mateNumberShift]);
  /** The board's snapshot has the stones added: no edit is under way. */
  const boardHasExtras =
    game.stones.filter((s) => s.moveNumber === 0).length ===
    extraStones.length;

  // The Mate tab with stones added that are not on the board (the tab
  // entered, or a game loaded): they are put on the position shown. Those
  // on the game's stones are taken away.
  useEffect(() => {
    if (
      tab !== "mate" ||
      mateMode ||
      thinking !== null ||
      extraStones.length === 0 ||
      editReturnRef.current !== null ||
      mateExitingRef.current
    ) {
      return;
    }
    const taken = gameRef.current.stones;
    const free = extraStones.filter(
      (e) => !taken.some((s) => samePoint(s.point, e.point)),
    );
    if (free.length < extraStones.length) {
      const n = extraStones.length - free.length;
      toast.info(
        n === 1
          ? "An added stone was on a stone of the game: it is taken away"
          : `${n} added stones were on stones of the game: they are taken away`,
      );
    }
    void editExtraStones(free);
    // `game`: a board given back or loaded reruns it.
  }, [editExtraStones, extraStones, game, mateMode, tab, thinking]);

  // The Mate tab on a position and attacker that has a mate kept: Mate
  // mode on it.
  useEffect(() => {
    if (
      tab !== "mate" ||
      mateMode ||
      thinking !== null ||
      !boardHasExtras ||
      mateExitingRef.current
    ) {
      return;
    }
    const line = mateLines[mateLineKey(currentMateKey, mateAttacker)];
    if (line) enterMateMode(line);
  }, [
    boardHasExtras,
    currentMateKey,
    enterMateMode,
    mateAttacker,
    mateLines,
    mateMode,
    tab,
    thinking,
  ]);

  /** The Mate tab shows no overlay: only its own mate; the Database tab
   * only the moves played next. */
  const shownOverlay: BoardOverlay =
    tab === "mate" || tab === "database" ? "none" : overlay;
  const overlayContent = useMemo(
    () =>
      computeOverlayContent(
        shownOverlay,
        currentAnalysis,
        shownMateRun,
        game.turn,
        game.fourBlock,
      ),
    [shownOverlay, currentAnalysis, shownMateRun, game.turn, game.fourBlock],
  );
  /** In Mate mode, the rest of the mate line from the board's position;
   * nothing while the solver answers a move off the line, and only its next
   * move with Next move. */
  const { line, marks, lineFirst } = useMemo(
    () =>
      mateLine !== null && mateStep !== null
        ? {
            line: mateDeviating
              ? []
              : mateLine.path.slice(
                  mateStep,
                  mateLineView === "next" ? mateStep + 1 : undefined,
                ),
            marks: [],
            lineFirst: game.turn,
          }
        : tab === "database"
          ? { line: [], marks: databaseMarkList, lineFirst: game.turn }
          : overlayContent,
    [
      mateLine,
      mateStep,
      mateDeviating,
      mateLineView,
      game.turn,
      overlayContent,
      databaseMarkList,
      tab,
    ],
  );
  /** The mate's finish, when the board shows the moves up to it. */
  const mateFinish = useMemo(() => {
    if (mateLine !== null && mateMode) {
      // With Next move, only once its next move is the last.
      if (mateDeviating) return [];
      if (
        mateLineView === "next" &&
        game.moves.length - mateLine.baseMoves.length <
          mateLine.path.length - 1
      ) {
        return [];
      }
      const base = mateLine.baseMoves.length;
      return mateFinishSegments(
        game.stones.filter((st) => st.moveNumber <= base),
        mateLine.path,
        mateLine.run.query.attacker,
        mateLine.end,
      );
    }
    return shownMateRun?.answer.status === "found"
      ? mateFinishSegments(
          game.stones,
          shownMateRun.answer.path,
          shownMateRun.query.attacker,
          shownMateRun.answer.end,
        )
      : [];
  }, [
    mateLine,
    mateMode,
    mateDeviating,
    mateLineView,
    shownMateRun,
    game.stones,
    game.moves.length,
  ]);

  /** Moving to the Mate or Database tab stops the engine: it keeps running
   * only where its search is shown, the Notebook and Engine tabs. Leaving the
   * Mate tab stops the mate solver and ends Mate mode, the board back as it
   * was before. */
  const changeTab = (next: TabId) => {
    if (next === tab) return;
    if (next === "mate" || next === "database") {
      stopAutoPlay();
      if (thinkingRef.current?.kind === "search") void stopSearch();
    }
    if (tab === "mate") {
      if (thinkingRef.current?.kind === "mate") void stopSearch();
      setPlacing(null);
      // The stones added come off the board, kept for the tab's return,
      // once Mate mode has given the board back.
      void exitMateMode().then(takeExtraStonesOff);
    }
    if (next !== "database") closeDatabasePreview();
    setTab(next);
  };

  const autoPlaying = enginePlays[0] && enginePlays[1];
  /** The colours the engine plays in Auto mode: those not set to Manual. */
  const engineSides: [boolean, boolean] = [
    !players[0].manual,
    !players[1].manual,
  ];

  /** In Auto mode, the best move so far of the engine to move: its finished
   * search's, or else its latest iteration's. */
  const playNowMove = useMemo(() => {
    if (!autoPlaying || game.outcome !== null) return null;
    const player = players[sideIndex(game.turn)];
    if (player.manual) return null;
    const name = engineDisplayName(player);
    const a = analyses.find((x) => x.engine === name && x.ply === game.ply);
    return a?.done?.result.best ?? a?.iterations.at(-1)?.result.best ?? null;
  }, [analyses, autoPlaying, game, players]);

  const mateQuery = mateQueryOf(mateForm, game.turn);
  const solveBlocked =
    game.outcome !== null
      ? "The game is over"
      : typeof mateQuery === "string"
        ? mateQuery
        : thinking !== null
          ? "Wait for the running search to end"
          : null;

  /** Stones can be added: in the Mate tab outside Mate mode, nothing
   * running. */
  const canAddStones = tab === "mate" && !mateMode && thinking === null;
  /** The colour a click on the board adds now, if any. */
  const addingStone = canAddStones ? placing : null;

  const humanToMove =
    game.outcome === null &&
    !(enginePlays[sideIndex(game.turn)] && engineSides[sideIndex(game.turn)]);

  const handleCopyMoves = async () => {
    try {
      const formatted = await client.formatMoves(game.moves);
      await navigator.clipboard.writeText(formatted);
      toast.success("Copied the moves");
    } catch (err) {
      toast.error("Could not copy the moves", { description: errorText(err) });
    }
  };

  /** A game found in the database, shown over the board in its own
   * orientation as recorded (as it would be loaded), at the board's
   * position's ply when the search was by position. */
  const previewDatabaseGame = async (row: DatabaseGameRowDto) => {
    const seq = ++databasePreviewSeq.current;
    try {
      const g = await client.databaseGame(
        row.index,
        database.filters.usePosition ? game.moves : null,
      );
      if (seq === databasePreviewSeq.current) setDatabasePreview(g);
    } catch (err) {
      toast.error("Could not read the game", { description: errorText(err) });
    }
  };

  /** The game shown over the board, put in the board's moves. */
  const loadDatabaseGame = async (g: DatabaseGameDto) => {
    closeDatabasePreview();
    try {
      const loaded = await loadRecord({ label: g.label, moves: g.moves }, g.ply);
      if (loaded && g.illegalAt !== null) {
        toast.warning(`Loaded up to move ${g.illegalAt - 1}`, {
          description: `Move ${g.illegalAt} of this game is not legal under Renju's rules.`,
        });
      }
    } catch (err) {
      toast.error("Could not load the game", { description: errorText(err) });
    }
  };

  /** Resets the board for a new game, of no file. */
  const resetGame = () => {
    stopAutoPlay();
    void stopSearch();
    gameRef.current = EMPTY_GAME;
    setGame(EMPTY_GAME);
    setAnalyses([]);
    setMateRun(null);
    setMateLine(null);
    setMateLines({});
    setMateMode(false);
    mateReturnRef.current = null;
    forgetExtraStonesBoard();
    setStatus("");
    setGameFile(null);
    setSavedMoves([]);
  };

  /** Reset: back to the moves as recorded in the game's file, or for a game
   * of no file, an empty board. */
  const handleReset = () => {
    if (gameFile === null) {
      resetGame();
      return;
    }
    loadingFileRef.current = gameFile;
    void loadRecord({ label: gameFile, moves: savedMoves });
  };

  /** Open: the system's open dialog, or the browser's file picker. */
  const handleOpenFile = async () => {
    if (!client.openGameFile) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const opened = await client.openGameFile();
      if (opened !== null) await loadFileText(opened.text, opened.path);
    } catch (err) {
      toast.error("Could not open the file", { description: errorText(err) });
    }
  };

  /** Save: every move of the game, to its file, or where the system's save
   * dialog says for a game from no file; off the desktop app, a download. */
  const handleSaveFile = async () => {
    const moves = game.allMoves;
    try {
      let saved: string | null;
      if (client.saveGameFile && client.saveFile) {
        if (gameFile !== null) {
          await client.saveFile(gameFile, moves);
          saved = gameFile;
        } else {
          saved = await client.saveGameFile(moves, DEFAULT_GAME_FILE);
        }
      } else {
        const formatted = await client.formatMoves(moves);
        const blob = new Blob([`${formatted}\n`], { type: "text/plain" });
        saved = gameFile ?? DEFAULT_GAME_FILE;
        downloadBlob(blob, saved);
      }
      if (saved !== null) {
        setGameFile(saved);
        setSavedMoves(moves);
        toast.success("Saved the game", { description: saved });
      }
    } catch (err) {
      toast.error("Could not save the game", { description: errorText(err) });
    }
  };

  /** Saves the board as shown, overlay and all, as a PNG. */
  const handleScreenshot = async () => {
    const svg = boardRef.current?.querySelector("svg");
    if (!svg) return;
    const name = "quintet-board.png";
    try {
      const png = await svgToPng(svg);
      if (client.saveImage) {
        const path = await client.saveImage(png, name);
        if (path !== null) {
          toast.success("Saved the screenshot", { description: path });
        }
      } else {
        downloadBlob(png, name);
        toast.success("Saved the screenshot", { description: name });
      }
    } catch (err) {
      toast.error("Could not save the screenshot", {
        description: errorText(err),
      });
    }
  };

  /** Save animation: the moves the board walks. In Mate mode, the game's
   * moves up to the mate line's base and the mate line after them, the
   * mate line offered first; else all the game's moves. */
  const openAnimationDialog = () => {
    if (mateMode && mateLine !== null) {
      const moves = [...mateLine.baseMoves, ...mateLine.path];
      const setup = mateLineSetup(mateLine);
      setAnimationSource({
        moves,
        extra: setup.stones,
        passAt: setup.passAt,
        from: mateLine.baseMoves.length,
        to: moves.length,
      });
    } else {
      setAnimationSource({
        moves: game.allMoves,
        extra: editingPosition ? extraStones : [],
        from: 0,
        to: game.allMoves.length,
      });
    }
  };

  /** Saves the board and its stones from one position to another as an
   * animated GIF, in the board's colour and with its numbers as shown. */
  const handleSaveAnimation = async ({
    moves,
    from,
    to,
    frameMs,
  }: AnimationRequest) => {
    const svg = boardRef.current?.querySelector("svg");
    const name = "quintet-board.gif";
    try {
      const gif = await boardAnimation({
        moves,
        extra: animationSource?.extra,
        passAt: animationSource?.passAt,
        from,
        to,
        frameMs,
        lastFrameMs: frameMs * ANIMATION_LAST_FRAME_HOLD,
        showNumbers,
        boardColor,
        font: svg ? getComputedStyle(svg).fontFamily : "sans-serif",
      });
      let saved: string | null;
      if (client.saveImage) {
        saved = await client.saveImage(gif, name);
      } else {
        downloadBlob(gif, name);
        saved = name;
      }
      if (saved !== null) {
        setAnimationSource(null);
        toast.success("Saved the animation", { description: saved });
      }
    } catch (err) {
      toast.error("Could not save the animation", {
        description: errorText(err),
      });
    }
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file) return;
    void file.text().then((txt) => loadFileText(txt, file.name));
  };

  /** The engine's time control, at the top of the Engine tab. */
  const presetBar = (
    <PresetBar
      presets={presets}
      preset={boardPresetOf(players, presets)}
      onSelectPreset={(p) =>
        // A colour set to Manual stays so.
        setPlayers((prev) => [
          {
            ...playerFromPreset(p, prev[0].externalCommand),
            manual: prev[0].manual,
          },
          {
            ...playerFromPreset(p, prev[1].externalCommand),
            manual: prev[1].manual,
          },
        ])
      }
      // After the menu has closed and given focus back to its button, so
      // that the dialog keeps the focus.
      onSelectCustom={() => window.setTimeout(() => setSettingsOpen(true))}
    />
  );

  return (
    <TooltipProvider>
      <div className="app-stage">
        <div
          className="app-frame mx-auto h-(--app-h) max-h-[720px] w-full max-w-[1280px] overflow-hidden portrait:flex portrait:max-h-none portrait:flex-col"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDropFile}
        >
          {/* Portrait (phones and tablets held upright): the two areas stack, the
            board on top spanning the width and the tabs filling the rest. The
            page itself never scrolls: the board and its controls stay put and
            only the tab contents scroll. A page scrolled under the status bar
            would also get the system's blur on iOS. */}
          <main className="grid h-full w-full grid-cols-2 portrait:flex portrait:min-h-0 portrait:flex-1 portrait:flex-col">
            {/* Board area: Board + Controls sharing exact width, on the side
              chosen in Display options (left by default). Its border divides
              it from the tabs: vertical beside them, horizontal above them. */}
            <section
              className={cn(
                "flex h-full min-h-0 flex-col items-center justify-center p-4 portrait:order-none portrait:h-auto portrait:shrink-0 portrait:border-x-0 portrait:border-b portrait:px-2 portrait:pb-3 portrait:pt-2",
                boardSide === "left" ? "border-r" : "order-last border-l",
              )}
            >
              <div className="flex w-[min(600px,100%,calc(var(--app-h)-7.5rem))] flex-col gap-2 portrait:w-full">
                <div ref={boardRef} className="relative">
                  <div inert={databasePreview !== null}>
                  <BoardView
                    stones={
                      databasePreview
                        ? stonesOf(databasePreview.moves)
                        : boardStones
                    }
                    // In Mate mode, only the mate's moves are marked last:
                    // not the game's own, on the mate's base.
                    lastMove={
                      databasePreview
                        ? (databasePreview.moves.at(-1) ?? null)
                        : mateStep === 0
                          ? null
                          : game.lastMove
                    }
                    veil={databasePreview !== null}
                    showNumbers={showNumbers}
                    boardColor={boardColor}
                    forbiddens={
                      showForbiddens && !databasePreview ? game.forbiddens : []
                    }
                    line={databasePreview ? [] : line}
                    lineFirst={lineFirst}
                    lineStart={
                      game.ply +
                      linePass -
                      mateNumberShift +
                      (lineFirst === game.turn ? 1 : 2)
                    }
                    highlightFirst={
                      shownOverlay === "pv" ||
                      shownMateRun !== undefined ||
                      mateMode
                    }
                    finish={databasePreview ? [] : mateFinish}
                    marks={databasePreview ? [] : marks}
                    hoverStone={
                      databasePreview
                        ? null
                        : tab === "mate" && !mateMode && placing !== null
                          ? addingStone
                          : humanToMove &&
                              !editingPosition &&
                              !(mateMode && thinking !== null)
                            ? game.turn
                            : null
                    }
                    focus={
                      !databasePreview && candidateFocus
                        ? { point: candidateFocus, player: game.turn }
                        : null
                    }
                    onPlay={(pt) => {
                      if (mateModeRef.current) {
                        void playInMateMode(pt);
                      } else if (tab === "mate" && placing !== null) {
                        // Adding stones: a click never plays a move.
                        if (addingStone !== null) {
                          placeExtraStone(pt, addingStone);
                        }
                      } else if (!editingPosition) {
                        void applyPlayMove(pt);
                      }
                    }}
                    onHoverPoint={setBoardHover}
                  />
                  </div>
                </div>

                <BoardControls
                  canUndo={
                    mateStep !== null
                      ? mateStep > 0
                      : !editingPosition && game.canUndo
                  }
                  canRedo={
                    mateLine !== null && mateStep !== null
                      ? !mateDeviating && mateStep < mateLine.path.length
                      : !editingPosition && game.canRedo
                  }
                  mateLine={
                    mateLine !== null && mateStep !== null
                      ? {
                          // The mate is dropped for its position and
                          // attacker: Mate mode does not come back on it.
                          onClear: () => {
                            const key = mateLineKey(
                              mateLine.run.movesKey,
                              mateLine.run.query.attacker,
                            );
                            setMateLines((lines) => {
                              const { [key]: _dropped, ...rest } = lines;
                              return rest;
                            });
                            setMateRun(null);
                            void exitMateMode();
                          },
                        }
                      : null
                  }
                  showNumbers={showNumbers}
                  showForbiddens={showForbiddens}
                  boardColor={boardColor}
                  layout={
                    portrait
                      ? null
                      : { boardSide, onSelectBoardSide: setBoardSide }
                  }
                  tabs={portrait ? { tab, onSelectTab: changeTab } : null}
                  overlay={overlay}
                  mate={
                    tab === "mate"
                      ? {
                          lineView: mateLineView,
                          onSelectLineView: setMateLineView,
                          canSolve: solveBlocked === null,
                          solving: thinking?.kind === "mate",
                          solveBlocked,
                          onSolve: () => {
                            if (typeof mateQuery !== "string") {
                              solveMate(mateQuery);
                            }
                          },
                          onStop: () => void stopSearch(),
                          placing,
                          onSelectPlacing: setPlacing,
                          canPlace: canAddStones,
                          extraStones: extraStones.length,
                          onClearExtraStones: () => {
                            setPlacing(null);
                            void editExtraStones([]);
                          },
                        }
                      : null
                  }
                  database={
                    tab === "database"
                      ? {
                          mostPlayed:
                            databaseMostPlayed &&
                            pointToNotation(databaseMostPlayed),
                          onPlayMostPlayed: () => {
                            if (databaseMostPlayed === null) return;
                            setCandidateFocus(null);
                            void applyPlayMove(databaseMostPlayed);
                          },
                          preview: databasePreview && {
                            label: databasePreview.label,
                            result: resultText(databasePreview.row.result),
                            moves: databasePreview.moves.length,
                          },
                          onClosePreview: closeDatabasePreview,
                          onOpenPreview: () => {
                            if (databasePreview) {
                              void loadDatabaseGame(databasePreview);
                            }
                          },
                          showMarks: showDatabaseMarks,
                          onToggleMarks: () =>
                            setShowDatabaseMarks((v) => !v),
                        }
                      : null
                  }
                  autoPlaying={autoPlaying}
                  engineSides={engineSides}
                  canPlayNow={playNowMove !== null}
                  onFirst={() => navigate("first")}
                  onUndo={() => navigate("undo")}
                  onRedo={() => navigate("redo")}
                  onLast={() => navigate("last")}
                  onToggleNumbers={() => setShowNumbers((v) => !v)}
                  onToggleForbiddens={() => setShowForbiddens((v) => !v)}
                  onSelectBoardColor={setBoardColor}
                  onStartAuto={() => setEnginePlays([true, true])}
                  onStopAuto={stopAutoPlay}
                  onPlayNow={() => {
                    if (playNowMove) void applyPlayMove(playNowMove);
                  }}
                  onSelectOverlay={setOverlay}
                  onCopyMoves={() => void handleCopyMoves()}
                  onScreenshot={() => void handleScreenshot()}
                  onSaveAnimation={openAnimationDialog}
                  onPasteMoves={() => setPasteOpen(true)}
                />
              </div>
            </section>

            {/* Tabs area (640x720), beside the board, below it in portrait */}
            <section className="flex h-full min-h-0 flex-col gap-4 overflow-hidden p-4 portrait:h-auto portrait:flex-1 portrait:px-2 portrait:pt-3">
              <Tabs
                value={tab}
                onValueChange={(v) => changeTab(v as TabId)}
                className="min-h-0 flex-1"
              >
                {/* In portrait the toolbar's tab button stands in for the
                  bar, leaving the tab its height. */}
                <TabsList
                  variant="line"
                  className="w-full justify-start border-b p-0 portrait:hidden [&_[data-slot=tabs-trigger]]:h-full [&_[data-slot=tabs-trigger]]:after:bottom-[-1px]"
                >
                  {TABS.map(({ id, label, icon: Icon }) => (
                    <TabsTrigger key={id} value={id} className="flex-none px-3">
                      <Icon />
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="notebook" className="min-h-0 overflow-y-auto">
                  <NotebookPanel
                    allMoves={game.allMoves}
                    ply={game.ply}
                    evalHistory={evalHistory}
                    onSelectPly={(p) => void navigateToPly(p)}
                    file={gameFile}
                    canSave={movesKey(game.allMoves) !== movesKey(savedMoves)}
                    onReset={handleReset}
                    onOpenFile={() => void handleOpenFile()}
                    onSaveFile={() => void handleSaveFile()}
                  />
                </TabsContent>

                <TabsContent
                  value="engine"
                  // In portrait the space is short: the summary scrolls away
                  // with the table instead of squeezing it.
                  className="flex min-h-0 flex-col gap-3 overflow-hidden portrait:overflow-y-auto"
                >
                  <div className="shrink-0">{presetBar}</div>
                  <div className="shrink-0">
                    <PositionSummary current={currentAnalysis} />
                  </div>
                  <div className="min-h-0 flex-1 portrait:flex-none">
                    <RootMovesTable
                      rootMoves={analyses.at(-1)?.rootMoves ?? []}
                      multipv={analyses.at(-1)?.multipv ?? false}
                      onHoverMove={setCandidateFocus}
                      boardFocus={boardHover}
                    />
                  </div>
                </TabsContent>

                <TabsContent
                  value="mate"
                  // gap-3 as in the Database tab, between its top row and the
                  // conditions under it.
                  className="flex min-h-0 flex-col gap-3 overflow-y-auto"
                >
                  <div className="shrink-0">
                    <MateBar
                      mode={mateForm.mode}
                      onSelectMode={(mode) =>
                        setMateForm((f) => ({ ...f, mode }))
                      }
                      attacker={mateForm.attacker}
                      // Mate mode on another attacker ends: it comes back on
                      // the attacker chosen if a mate is kept for it. On the
                      // same one (Auto and its colour), it stays as it is.
                      onSelectAttacker={(attacker) => {
                        setMateForm((f) => ({ ...f, attacker }));
                        const line = mateLineRef.current;
                        if (!mateModeRef.current || !line) return;
                        const chosen =
                          attacker === "auto" ? line.run.turn : attacker;
                        if (chosen !== line.run.query.attacker) {
                          void exitMateMode();
                        }
                      }}
                      showParams={showMateParams}
                      onToggleParams={setShowMateParams}
                      paramsChanged={mateParamsChanged(mateForm)}
                      onResetParams={() => setMateForm(resetMateParams)}
                    />
                  </div>
                  {showMateParams && (
                    <div className="shrink-0">
                      <MateParams form={mateForm} onChangeForm={setMateForm} />
                    </div>
                  )}
                  <MatePanel
                    form={mateForm}
                    turn={game.turn}
                    runningSec={
                      thinking?.kind === "mate" ? thinkingElapsedSec : null
                    }
                    run={
                      mateRun?.query.attacker === mateAttacker ? mateRun : null
                    }
                    line={
                      mateLine !== null && mateStep !== null
                        ? {
                            line: mateLine,
                            step: mateStep,
                            fromOne: mateLineView === "fromOne",
                          }
                        : null
                    }
                    currentKey={currentMateKey}
                    extraStones={mateMode ? [] : extraStones}
                  />
                </TabsContent>


                <TabsContent value="database" className="min-h-0 overflow-y-auto">
                  <DatabasePanel
                    menu={
                      database.info !== null && (
                        <DatabaseMenu
                          file={{
                            name: database.name,
                            games: database.info.games,
                            date: database.info.date,
                          }}
                          opening={database.opening}
                          onOpen={database.open}
                          onClose={() => {
                            closeDatabasePreview();
                            setCandidateFocus(null);
                            database.close();
                          }}
                        />
                      )
                    }
                    info={database.info}
                    name={database.name}
                    opening={database.opening}
                    filters={database.filters}
                    onChangeFilters={database.setFilters}
                    onSuggest={database.suggest}
                    showConditions={databaseConditions}
                    onToggleConditions={setDatabaseConditions}
                    result={
                      database.resultKey ===
                      (database.filters.usePosition ? currentKey : null)
                        ? database.result
                        : null
                    }
                    searching={database.searching}
                    turn={game.turn}
                    onOpen={database.open}
                    view={databaseView}
                    onChangeView={setDatabaseView}
                    onPlayMove={(pt) => {
                      setCandidateFocus(null);
                      void applyPlayMove(pt);
                    }}
                    onHoverMove={setCandidateFocus}
                    onLoadGame={(row) => void previewDatabaseGame(row)}
                    previewIndex={databasePreview?.row.index ?? null}
                    onLoadMore={database.loadMore}
                  />
                </TabsContent>
              </Tabs>

              {status && (
                <p className="text-sm text-muted-foreground">{status}</p>
              )}
            </section>
          </main>
        </div>
      </div>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent
          aria-describedby={undefined}
          // Focus the dialog itself: focusing its first button would pop up
          // the button's tooltip.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className={
            portrait
              ? "flex max-h-[calc(var(--app-h)-2rem)] flex-col outline-none sm:max-w-lg"
              : // As tall as the screen allows, whatever it shows, so that its
                // size stays put when its contents change.
                "flex h-[calc(var(--app-h)-2rem)] flex-col outline-none sm:max-w-[min(64rem,calc(100%-4rem))]"
          }
        >
          <DialogHeader className="shrink-0 text-left">
            <DialogTitle>Settings</DialogTitle>
          </DialogHeader>
          <SettingsPanel
            layout={portrait ? "tabs" : "columns"}
            onPickExternal={client.pickEngineFile}
            presets={presets}
            engineParams={engineParams}
            players={players}
            onChange={(idx, next) =>
              setPlayers((prev) =>
                idx === 0 ? [next, prev[1]] : [prev[0], next],
              )
            }
          />
        </DialogContent>
      </Dialog>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".txt,.tsv,.psq,.renju,text/plain"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void file.text().then((txt) => loadFileText(txt, file.name));
          e.target.value = "";
        }}
      />
      <input
        ref={databaseInputRef}
        type="file"
        className="hidden"
        accept=".rif,.gz,.xml,application/gzip,application/xml,text/xml"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void database.openFile(file);
          e.target.value = "";
        }}
      />
      <PasteMovesDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        text={movesText}
        onChangeText={setMovesText}
        onLoad={async (text) => (await loadText(text)) !== null}
      />
      <AnimationDialog
        source={animationSource}
        onClose={() => setAnimationSource(null)}
        onSave={handleSaveAnimation}
      />
      <PickGameDialog
        records={records}
        onPick={(rec) => {
          setRecords([]);
          void loadRecord(rec);
        }}
        onCancel={() => {
          loadingFileRef.current = null;
          setRecords([]);
        }}
      />
      {/* Over the board, just above its bottom edge; on screens wider than
          Sonner's mobile layout, centered on the board rather than the
          window (in that layout the board spans the window). */}
      <Toaster
        position="bottom-center"
        className="min-[601px]:left-(--board-center)!"
        offset={
          boardBox === null
            ? undefined
            : { bottom: boardBox.bottomGap + TOAST_INSET }
        }
        mobileOffset={
          boardBox === null
            ? undefined
            : { bottom: boardBox.bottomGap + TOAST_INSET }
        }
        style={
          boardBox === null
            ? undefined
            : ({
                "--board-center": `${boardBox.centerX}px`,
              } as React.CSSProperties)
        }
      />
    </TooltipProvider>
  );
}

export default App;
