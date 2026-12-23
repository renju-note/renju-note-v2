import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  MatePanel,
  MateParams,
  mateParamsChanged,
  resetMateParams,
} from "@/components/analysis/MatePanel";
import { PositionSummary } from "@/components/analysis/PositionSummary";
import { MateBar } from "@/components/analysis/MateBar";
import { RootMovesTable } from "@/components/analysis/RootMovesTable";
import {
  navTarget,
  useMate,
  type MateReport,
  type NavKind,
  type StartMateCall,
} from "@/components/analysis/useMate";
import {
  BoardControls,
  type BoardSide,
} from "@/components/board/BoardControls";
import { BoardView, type BoardColor } from "@/components/board/BoardView";
import { DatabaseMenu } from "@/components/database/DatabaseMenu";
import { PresetBar } from "@/components/settings/PresetBar";
import {
  DiscardChangesDialog,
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
import { useNotebook, type GameFile } from "@/components/notebook/useNotebook";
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
} from "@/components/database/DatabasePanel";
import { useDatabase } from "@/components/database/useDatabase";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getEngineClient } from "@/engine";
import {
  boardMultipvOn,
  boardPresetOf,
  computeOverlayContent,
  databaseMarks,
  engineDisplayName,
  maxMultipv,
  movesKey,
  multipvOn,
  pointToNotation,
  resultText,
  type AnalysisState,
  type BoardOverlay,
  type EngineParamDto,
  type EngineReportDto,
  type MateLine,
  type RootAnalysisDto,
  type GameSnapshotDto,
  playerFromPreset,
  playerLimits,
  type PlayerSettings,
  type PlayerDto,
  type PointDto,
  type PresetDto,
  type DatabaseGameDto,
  type DatabaseGameRowDto,
  type RecordDto,
  shownPresets,
  withMultipv,
} from "@/engine/types";
import { boardAnimation, stonesOf } from "@/lib/board-animation";
import { downloadBlob, svgToPng } from "@/lib/image";
import {
  analysisOf,
  databaseGameInfo,
  gameInfoIsEmpty,
  EMPTY_NOTEBOOK,
  looksLikeNotebook,
  notebookFileName,
  notebookOf,
  openNotebook,
  parsePoint,
  toNotebook,
  withGame,
  type NotebookAnalysis,
  type NotebookData,
} from "@/lib/notebook";
import {
  hasMoves,
  lineThrough,
  nextMoves,
  startsWithMoves,
  variationMarks,
} from "@/lib/variations";
import { useMediaQuery } from "@/lib/use-media-query";
import { TABS, type TabId } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { errorText } from "@/lib/error-text";
import { countOf } from "@/lib/format";
import { keyIsTaken, keyMovedFocus, releaseClickFocus } from "@/lib/keyboard";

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
   * the player has no limits (`analyze`), or the position was gone back to
   * (`visitedRef`). */
  holdMove: boolean;
  /** A mate call's answer goes here. */
  onMate?: (report: MateReport) => void;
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

/** A game to load, with its notebook if it has one. */
interface LoadedGame {
  /** Where the game is from, if there is something to say of it. */
  label: string | null;
  moves: PointDto[];
  data?: NotebookData;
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

/** The files the Database tab opens: a game's are not XML, or compressed. */
const DATABASE_FILE = /\.(rif|xml|gz)$/i;

/** What the running search's results are recorded with. */
interface SearchRecord {
  seq: number;
  engine: NotebookAnalysis["engine"];
  limits: NonNullable<NotebookAnalysis["limits"]>;
  root: RootAnalysisDto | undefined;
}

/** Until the presets arrive: the "analyze" preset's numbers. */
const INITIAL_PLAYER: PlayerSettings = {
  engine: "alphabeta",
  externalCommand: DEFAULT_EXTERNAL_COMMAND,
  turnMs: 0,
  fraction: 0.9,
  maxNodes: 0,
  timePreset: "analyze",
  params: {},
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
  const notebook = useNotebook();
  const { addAnalysis, addPlayed, open: openInNotebook } = notebook;
  const notebookRef = notebook.dataRef;
  const [overlay, setOverlay] = useState<BoardOverlay>("eval");
  const [showNumbers, setShowNumbers] = useState(true);
  const [showForbiddens, setShowForbiddens] = useState(true);
  /** On the Notebook tab, the moves that follow the board's position. */
  const [showVariations, setShowVariations] = useState(true);
  const [boardColor, setBoardColor] = useState<BoardColor>("kaya");
  const [boardSide, setBoardSide] = useState<BoardSide>("left");
  const [status, setStatus] = useState("");
  const [movesText, setMovesText] = useState("");
  const [records, setRecords] = useState<RecordDto[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  /** The moves Save animation offers, while its dialog is open. */
  const [animationSource, setAnimationSource] =
    useState<AnimationSource | null>(null);
  /** Answers the dialog that asks whether unsaved changes may go; `null`
   * while it is closed. */
  const [answerDiscard, setAnswerDiscard] = useState<{
    answer: (discard: boolean) => void;
  } | null>(null);
  /** The file the game being loaded comes from, taken by `loadRecord`: null
   * for a game from no file (pasted, from the database, …). */
  const loadingFileRef = useRef<GameFile | null>(null);
  /** The browser's file picker, for Open off the desktop app. */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const databaseInputRef = useRef<HTMLInputElement>(null);
  /** A game found, shown over the board until it is taken or let go. */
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
  const searchRecordRef = useRef<SearchRecord | null>(null);
  const inFlightMoveRef = useRef(false);
  const enginePlaysRef = useRef<[boolean, boolean]>([false, false]);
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
  const thinkingRef = useRef<ThinkingState | null>(null);
  const gameRef = useRef<GameSnapshotDto>(game);
  gameRef.current = game;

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

  /** Shows what the engine or the mate solver is thinking about, or that
   * it thinks about nothing, kept in `thinkingRef` too for the callbacks. */
  const showThinking = useCallback((next: ThinkingState | null) => {
    thinkingRef.current = next;
    setThinking(next);
  }, []);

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
    showThinking(null);
    await client.stopSearch();
  }, [client, showThinking]);

  const stopAutoPlay = useCallback(() => {
    enginePlaysRef.current = [false, false];
    setEnginePlaysState([false, false]);
    if (thinkingRef.current?.autoPlay) {
      void stopSearch();
    }
  }, [stopSearch]);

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
      const shown = {
        ...next,
        allMoves,
        canRedo: allMoves.length > next.moves.length,
      };
      gameRef.current = shown;
      setGame(shown);
      setStatus("");
      if (shown.outcome !== null) setEnginePlays([false, false]);
    },
    [addPlayed, notebookRef, setEnginePlays],
  );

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
          showPlayed(next);
        }
      } catch (err) {
        if (searchSeqRef.current === seq) {
          setStatus(errorText(err));
        }
      } finally {
        if (searchSeqRef.current === seq) {
          inFlightMoveRef.current = false;
        }
      }
    },
    [client, showPlayed, stopSearch],
  );

  /** Shows the position after `ply` moves of `line`. The engine, if it plays,
   * goes on there: the auto-play effect starts its search on it. */
  const navigateTo = useCallback(
    async (line: PointDto[], ply: number) => {
      const clamped = Math.max(0, Math.min(line.length, ply));
      // As in `applyPlayMove`: no search on the old position meanwhile.
      const stopping = stopSearch();
      inFlightMoveRef.current = true;
      const seq = searchSeqRef.current;
      navigationRef.current = { seq, line, ply: clamped };
      await stopping;
      try {
        const next = await client.gameSnapshot(line, clamped);
        if (searchSeqRef.current !== seq) return;
        if (enginePlaysRef.current[0] || enginePlaysRef.current[1]) {
          visitedRef.current = next;
        }
        gameRef.current = next;
        setGame(next);
        setStatus("");
      } catch (err) {
        if (searchSeqRef.current === seq) setStatus(errorText(err));
      } finally {
        if (searchSeqRef.current === seq) {
          inFlightMoveRef.current = false;
          navigationRef.current = null;
        }
      }
    },
    [client, stopSearch],
  );

  /** Whether a move found in `g` waits for Play now: see `visitedRef`. */
  const holdsMoveAt = useCallback(
    (g: GameSnapshotDto) => visitedRef.current === g && g.canRedo,
    [],
  );

  /** Shows the position after `moves`, on the board's line if it goes
   * through it. */
  const showMoves = useCallback(
    (moves: PointDto[]) =>
      navigateTo(
        lineThrough(notebookRef.current, moves, gameRef.current.allMoves),
        moves.length,
      ),
    [navigateTo, notebookRef],
  );

  const handleReport = useCallback(
    (seq: number, report: EngineReportDto) => {
      const currentThinking = thinkingRef.current;
      if (!currentThinking || currentThinking.seq !== seq) return;
      const { engine, moves } = currentThinking;
      const key = movesKey(moves);

      if (report.kind === "failed") {
        setAnalyses((prev) => prev.filter((a) => a.engine !== engine));
        showThinking(null);
        setStatus(report.error);
        return;
      }

      if (report.kind === "mate") {
        showThinking(null);
        currentThinking.onMate?.(report);
        return;
      }

      const record = searchRecordRef.current;
      if (record?.seq === seq) {
        if (report.kind === "engine") {
          record.engine = { name: report.name, version: report.version };
          return;
        }
        if (report.kind === "root") record.root = report.analysis;
        if (report.kind === "progress" || report.kind === "done") {
          const analysis = analysisOf(report.result, record.root, {
            engine: record.engine,
            elapsedMs: report.elapsedMs,
            limits: record.limits,
          });
          if (analysis !== null) addAnalysis(moves, analysis);
        }
      }

      setAnalyses((prev) =>
        prev.map((a) => {
          if (a.engine !== engine || a.movesKey !== key) return a;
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
              return {
                ...a,
                iterations: [
                  ...a.iterations,
                  { result: report.result, elapsedMs: report.elapsedMs },
                ],
              };
            case "done":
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
          key === movesKey(gameRef.current.moves) &&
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
                  inFlightMoveRef.current = false;
                  showPlayed(next);
                  showThinking(null);
                })
                .catch((err) => {
                  if (searchSeqRef.current !== seq) return;
                  inFlightMoveRef.current = false;
                  showThinking(null);
                  setStatus(errorText(err));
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
          setStatus("The engine found no move");
        }
        showThinking(null);
      }
    },
    [addAnalysis, client, showPlayed, showThinking],
  );

  /** Shows `thinking` and starts its job with `start`: a job that cannot
   * start ends with its error, unless another has started since. */
  const runThinking = useCallback(
    async (thinking: ThinkingState, start: () => Promise<unknown>) => {
      showThinking(thinking);
      try {
        await start();
      } catch (err) {
        if (thinkingRef.current?.seq === thinking.seq) {
          showThinking(null);
          setStatus(errorText(err));
        }
      }
    },
    [showThinking],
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
        holdMove: analyzesOnly(player) || holdsMoveAt(g),
      };

      searchRecordRef.current = {
        seq,
        // Until the engine gives its own name and version.
        engine: { name, version: null },
        limits: { timeMs, maxNodes: maxNodes > 0 ? maxNodes : null },
        root: undefined,
      };

      setAnalyses((prev) => [
        ...prev.filter((a) => a.engine !== name),
        {
          movesKey: movesKey(g.moves),
          turn: g.turn,
          engine: name,
          multipv: multipvOn(player.params),
          root: null,
          rootMoves: [],
          iterations: [],
          done: null,
        },
      ]);

      await runThinking(nextThinking, () =>
        client.startSearch(
          {
            moves: g.moves,
            engineKind: player.engine,
            externalCommand: player.externalCommand,
            params: player.params,
            maxNodes,
            timeMs,
          },
          (report) => handleReport(seq, report),
        ),
      );
    },
    [client, handleReport, holdsMoveAt, players, runThinking],
  );

  /** Asks quintet `query` on the position after `moves` with `setup`; the
   * answer goes to `onMate`. */
  const startMateCall: StartMateCall = useCallback(
    async (query, moves, setup, onMate, deviation = false) => {
      const g = gameRef.current;
      const seq = ++searchSeqRef.current;
      const nextThinking: ThinkingState = {
        seq,
        kind: "mate",
        since: performance.now(),
        engine: "quintet",
        ply: g.ply,
        turn: g.turn,
        moves: [...moves],
        autoPlay: false,
        timeMs: null,
        holdMove: false,
        onMate,
        deviation,
      };
      await runThinking(nextThinking, () =>
        client.startMate({ moves, setup, query }, (report) =>
          handleReport(seq, report),
        ),
      );
    },
    [client, handleReport, runThinking],
  );

  const showGame = useCallback((next: GameSnapshotDto) => {
    gameRef.current = next;
    setGame(next);
    setStatus("");
  }, []);

  const mate = useMate({
    client,
    game,
    gameRef,
    showGame,
    setStatus,
    active: tab === "mate",
    thinking,
    thinkingRef,
    stopSearch,
    startMateCall,
    lines: notebook.lines,
    keepLine: notebook.keepMate,
    dropLine: notebook.dropMate,
  });

  /** The arrows (and their keys): the game's moves, or what the Mate tab
   * walks instead. */
  const navigate = useCallback(
    (kind: NavKind): boolean => {
      const inMate = mate.navigate(kind);
      if (inMate !== null) return inMate;
      const g = gameRef.current;
      // From where a press just before this one is still going.
      const going = navigationRef.current;
      const { line, ply } =
        going?.seq === searchSeqRef.current
          ? going
          : { line: g.allMoves, ply: g.ply };
      const target = navTarget(kind, ply, line.length);
      if (target < 0 || target > line.length || target === ply) return false;
      void navigateTo(line, target);
      return true;
    },
    [mate.navigate, navigateTo],
  );

  /** Shows the move played instead of the board's last, the one `step` after
   * it in the tree: false when there is none, or the board's moves are not
   * the game's own. */
  const navigateSibling = useCallback(
    (step: 1 | -1): boolean => {
      const { moves } = gameRef.current;
      if (mate.mode || mate.editing || moves.length === 0) return false;
      const before = moves.slice(0, -1);
      const siblings = nextMoves(notebookRef.current, before);
      const last = movesKey(moves.slice(-1));
      const at = siblings.findIndex((p) => movesKey([p]) === last);
      const target = siblings[at + step];
      if (at < 0 || !target) return false;
      void showMoves([...before, target]);
      return true;
    },
    [mate.editing, mate.mode, notebookRef, showMoves],
  );

  /** Loads a game, shown at `ply` (else its end). */
  const loadRecord = useCallback(
    async (rec: LoadedGame, ply?: number) => {
      const file = loadingFileRef.current;
      loadingFileRef.current = null;
      stopAutoPlay();
      await stopSearch();
      try {
        const next = await client.gameSnapshot(rec.moves, ply ?? rec.moves.length);
        gameRef.current = next;
        setGame(next);
        openInNotebook(
          rec.data ?? notebookOf(next.allMoves),
          file,
        );
        setAnalyses([]);
        mate.forgetGame();
        setStatus(loadedText(next, rec.label));
        return next;
      } catch (err) {
        toast.error("Could not load the game", { description: errorText(err) });
        return null;
      }
    },
    [client, mate.forgetGame, openInNotebook, stopAutoPlay, stopSearch],
  );

  /** Loads the game in `text`, a notebook or move lists, the game then being
   * that of the file at `path` if given; with several games, offers them to
   * pick from and gives `"pick"`. */
  const loadText = useCallback(
    async (
      text: string,
      path: string | null = null,
    ): Promise<GameSnapshotDto | "pick" | null> => {
      loadingFileRef.current = null;
      if (looksLikeNotebook(text)) {
        const data = openNotebook(await client.parseNotebook(text));
        loadingFileRef.current = path === null ? null : { path, notebook: true };
        return loadRecord({
          label: path,
          moves: data.moves.map(parsePoint),
          data,
        });
      }
      const parsed = await client.parseRecords(text);
      if (parsed.length > 0 || text.trim() === "") {
        loadingFileRef.current = path === null ? null : { path, notebook: false };
      }
      if (parsed.length === 0) {
        if (text.trim() === "") {
          return loadRecord({ label: path, moves: [] });
        }
        toast.error("Could not load the game", {
          description: "No moves found in the text",
        });
        return null;
      }
      if (parsed.length === 1) {
        setRecords([]);
        return loadRecord({ label: path, moves: parsed[0].moves });
      }
      setRecords(parsed);
      return "pick";
    },
    [client, loadRecord],
  );

  /** Loads the game of the file `read` gives, if any, saying why when it
   * cannot. */
  const loadFile = async (
    read: () => Promise<{ path: string; text: string } | null>,
  ) => {
    try {
      const file = await read();
      if (file !== null) await loadText(file.text, file.path);
    } catch (err) {
      toast.error("Could not open the file", { description: errorText(err) });
    }
  };

  /** Loads the game of a file picked in the browser or dropped. */
  const loadBrowserFile = (file: File) =>
    loadFile(async () => ({ path: file.name, text: await file.text() }));

  /** Loads the game in a text of no file, saying why when it cannot. Gives
   * whether there is one, or several to pick from. */
  const loadPasted = async (text: string): Promise<boolean> => {
    try {
      return (await loadText(text)) !== null;
    } catch (err) {
      toast.error("Could not load the game", { description: errorText(err) });
      return false;
    }
  };

  /** Whether another game may take the notebook's place: asked when it has
   * unsaved changes. */
  const mayDiscard = async (): Promise<boolean> => {
    if (!notebook.asksBeforeLeaving) return true;
    return new Promise((resolve) =>
      setAnswerDiscard({
        answer: (discard) => {
          setAnswerDiscard(null);
          resolve(discard);
        },
      }),
    );
  };

  // The browser asks before the page goes with unsaved changes.
  const asksBeforeLeavingRef = useRef(false);
  asksBeforeLeavingRef.current = notebook.asksBeforeLeaving;
  useEffect(() => {
    if (client.isNative) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (asksBeforeLeavingRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [client]);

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
          await loadPasted(startup.moves);
        } else if (startup.open && client.openFile) {
          const path = startup.open;
          await loadFile(async () => ({ path, text: await client.openFile!(path) }));
        }
      } catch (err) {
        if (!cancelled) {
          setStatus(errorText(err));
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
    // The move that ends a game stops the engine; an ended position only
    // passed by, on the way to others, has it wait.
    if (game.outcome !== null) return;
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
      // its time control: there is nothing to search. Not with moves to redo:
      // gone back to, it is analysed as any other position.
      if (game.allMoves.length === 0 && players[sideIdx].engine === "alphabeta") {
        void applyPlayMove(OPENING_MOVE);
        return;
      }
      const name = engineDisplayName(players[sideIdx]);
      const existing = analyses.find(
        (a) => a.engine === name && a.movesKey === movesKey(game.moves),
      );
      const best = existing?.done?.result.best;
      if (best) {
        // Without limits, or gone back to, the found move waits for Play now.
        if (!analyzesOnly(players[sideIdx]) && !holdsMoveAt(game)) {
          void applyPlayMove(best);
        }
      } else {
        void startSearch(true);
      }
    }
  }, [
    analyses,
    applyPlayMove,
    enginePlays,
    game,
    holdsMoveAt,
    players,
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
      if (keyIsTaken(e)) return;
      // A game found is shown over the board: the board stays as it is.
      if (databasePreviewRef.current) {
        if (e.key === "Escape") closeDatabasePreview();
        return;
      }
      if (keyMovedFocus(e)) return;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        if (navigateSibling(e.key === "ArrowUp" ? -1 : 1)) e.preventDefault();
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
  }, [navigate, navigateSibling, closeDatabasePreview]);

  const currentKey = movesKey(game.moves);
  const currentAnalysis = useMemo(
    () => [...analyses].reverse().find((a) => a.movesKey === currentKey),
    [analyses, currentKey],
  );

  const database = useDatabase(
    client,
    game.moves,
    currentKey,
    tab === "database",
    () => databaseInputRef.current?.click(),
  );
  // A game shown over the board is the database's it was found in.
  useEffect(closeDatabasePreview, [database.info, closeDatabasePreview]);
  /** The moves played next in the board's position, found by the Database
   * tab's search, if it searches by position. */
  const databaseNextMoves = database.filters.usePosition
    ? (database.result?.nextMoves ?? null)
    : null;
  /** On the Database tab, the moves played next in the board's position. */
  const databaseMarkList = useMemo(
    () =>
      showDatabaseMarks && databaseNextMoves !== null
        ? databaseMarks(databaseNextMoves, game.turn)
        : [],
    [showDatabaseMarks, databaseNextMoves, game.turn],
  );
  /** On the Database tab, the next move played most in the board's
   * position: what the toolbar's Top move plays. */
  const databaseMostPlayed = databaseNextMoves?.[0]?.point ?? null;
  /** The engine's overlay is the Engine tab's alone: the Mate tab shows only
   * its own mate, the Database tab only the moves played next. */
  const shownOverlay: BoardOverlay = tab === "engine" ? overlay : "none";
  const overlayContent = useMemo(
    () =>
      computeOverlayContent(
        shownOverlay,
        currentAnalysis,
        mate.shownRun ?? undefined,
        game.turn,
        game.fourBlock,
      ),
    [shownOverlay, currentAnalysis, mate.shownRun, game.turn, game.fourBlock],
  );
  /** On the Notebook tab, the notebook's moves from the board's position. */
  const variationMarkList = useMemo(
    () =>
      tab === "notebook" && showVariations
        ? variationMarks(notebook.data, game.moves, game.allMoves)
        : [],
    [tab, showVariations, notebook.data, game.moves, game.allMoves],
  );
  /** The line on the board: in Mate mode the rest of the mate line, in the
   * Database tab the moves played next as marks, in the Notebook tab
   * the notebook's moves, else the overlay's. */
  const { line, marks, lineFirst } = useMemo(
    () =>
      mate.rest !== null
        ? { line: mate.rest, marks: [], lineFirst: game.turn }
        : tab === "database"
          ? { line: [], marks: databaseMarkList, lineFirst: game.turn }
          : {
              ...overlayContent,
              marks:
                tab === "notebook" ? variationMarkList : overlayContent.marks,
            },
    [
      mate.rest,
      game.turn,
      overlayContent,
      databaseMarkList,
      variationMarkList,
      tab,
    ],
  );

  /** Leaving the Engine tab stops the engine: it runs only where its search
   * is shown. Leaving the Mate tab stops the mate solver and ends Mate mode,
   * the board back as it was before. */
  const changeTab = (next: TabId) => {
    if (next === tab) return;
    if (tab === "engine") {
      stopAutoPlay();
      if (thinkingRef.current?.kind === "search") void stopSearch();
    }
    if (tab === "mate") mate.leave();
    if (next !== "database") closeDatabasePreview();
    setTab(next);
  };

  /** Start, in the Engine tab, where the Notebook tab's goes too. */
  const startEngine = () => {
    changeTab("engine");
    visitedRef.current = null;
    setEnginePlays([true, true]);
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
    const a = analyses.find(
      (x) => x.engine === name && x.movesKey === currentKey,
    );
    return a?.done?.result.best ?? a?.iterations.at(-1)?.result.best ?? null;
  }, [analyses, autoPlaying, currentKey, game, players]);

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

  /** Tells that a database's game was taken only up to an illegal move. */
  const warnIllegal = (g: DatabaseGameDto) => {
    if (g.illegalAt === null) return;
    toast.warning(`Loaded up to move ${g.illegalAt - 1}`, {
      description: `Move ${g.illegalAt} of this game is not legal under Renju's rules.`,
    });
  };

  /** The game shown over the board, put in place of the notebook's and shown
   * in the Notebook tab. */
  const loadDatabaseGame = async (g: DatabaseGameDto) => {
    if (!(await mayDiscard())) return;
    closeDatabasePreview();
    try {
      const loaded = await loadRecord(
        {
          label: g.label,
          moves: g.moves,
          data: withGame(notebookOf(g.moves), databaseGameInfo(g)),
        },
        g.ply,
      );
      if (loaded) changeTab("notebook");
      if (loaded) warnIllegal(g);
    } catch (err) {
      toast.error("Could not load the game", { description: errorText(err) });
    }
  };

  /** The game shown over the board, added to the notebook as a variation. The
   * Database tab and the board's position stay, to go on with the search. */
  const addDatabaseGame = (g: DatabaseGameDto) => {
    closeDatabasePreview();
    const { at, added } = notebook.addGame(g.moves, databaseGameInfo(g));
    if (added) {
      refreshLine();
      toast.success("Added the game as a variation", {
        description: `From move ${at.length}, ${pointToNotation(at[at.length - 1])}`,
      });
    } else toast.info("The notebook already has all the moves of this game");
    warnIllegal(g);
  };

  /** Close: an empty board for a new game, of no file. */
  const handleClose = () => {
    stopAutoPlay();
    void stopSearch();
    gameRef.current = EMPTY_GAME;
    setGame(EMPTY_GAME);
    setAnalyses([]);
    mate.forgetGame();
    setStatus("");
    openInNotebook(EMPTY_NOTEBOOK, null);
  };

  /** Reset: back to the notebook as recorded in the game's file. */
  const handleReset = () => {
    const { file, saved } = notebook;
    if (file === null) return;
    loadingFileRef.current = file;
    void loadRecord({
      label: file.path,
      moves: saved.moves.map(parsePoint),
      data: saved,
    });
  };

  /** Open: the system's open dialog, or the browser's file picker. */
  const handleOpenFile = async () => {
    if (!(await mayDiscard())) return;
    if (!client.openGameFile) {
      fileInputRef.current?.click();
      return;
    }
    await loadFile(client.openGameFile);
  };

  /** Save: the notebook, to its file, or where
   * the system's save dialog says for a game of no notebook file; off the
   * desktop app, a download. */
  const handleSaveFile = async () => {
    const content = notebookRef.current;
    const file = notebook.file;
    const name = notebookFileName(file?.path ?? null);
    try {
      const text = await client.formatNotebook(toNotebook(content));
      let saved: string | null;
      if (client.saveGameFile && client.saveFile) {
        if (file?.notebook) {
          await client.saveFile(file.path, text);
          saved = file.path;
        } else {
          saved = await client.saveGameFile(text, name);
        }
      } else {
        saved = file?.notebook ? file.path : name;
        downloadBlob(new Blob([text], { type: "application/json" }), saved);
      }
      if (saved !== null) {
        notebook.markSaved(content, saved);
        toast.success("Saved the notebook", { description: saved });
      }
    } catch (err) {
      toast.error("Could not save the notebook", { description: errorText(err) });
    }
  };

  /** Saves the board as shown, overlay and all, as a PNG. */
  const handleScreenshot = async () => {
    const svg = boardRef.current?.querySelector("svg");
    if (!svg) return;
    const name = "renju-board.png";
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

  /** Save animation: the moves the board walks, as the Mate tab has them. */
  const openAnimationDialog = () => setAnimationSource(mate.animationSource());

  /** Saves the board and its stones from one position to another as an
   * animated GIF, in the board's colour and with its numbers as shown. */
  const handleSaveAnimation = async ({
    moves,
    from,
    to,
    frameMs,
  }: AnimationRequest) => {
    const svg = boardRef.current?.querySelector("svg");
    const name = "renju-board.gif";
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
    if (DATABASE_FILE.test(file.name)) {
      changeTab("database");
      closeDatabasePreview();
      void database.openFile(file);
      return;
    }
    void mayDiscard().then(async (yes) => {
      if (yes) await loadBrowserFile(file);
    });
  };

  /** Starts the engine on the position after `moves`, in the Engine tab. */
  const analyzePosition = async (moves: PointDto[]) => {
    await showMoves(moves);
    // With both colours set to Manual there is no engine to start.
    if (engineSides[0] || engineSides[1]) startEngine();
    else changeTab("engine");
  };

  /** Shows a mate kept for a position of the game in the Mate tab. */
  const showMate = async (line: MateLine) => {
    await showMoves(line.baseMoves);
    mate.recall(line);
    changeTab("mate");
  };

  /** The variations have changed: the board's line goes on as the tree does
   * now, the position staying. */
  const refreshLine = () => {
    const { moves, allMoves } = gameRef.current;
    const line = lineThrough(
      notebookRef.current,
      hasMoves(notebookRef.current, allMoves) ? allMoves : moves,
    );
    const next = {
      ...gameRef.current,
      allMoves: line,
      canRedo: line.length > moves.length,
    };
    gameRef.current = next;
    setGame(next);
  };

  /** Adds `line`, an engine's or a mate's after the position of `moves`, as
   * a variation. */
  const handleAddVariation = async (moves: PointDto[], line: PointDto[]) => {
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
  const handleSetMainLine = (moves: PointDto[]) =>
    notebook.setMainLine(
      lineThrough(notebookRef.current, moves, gameRef.current.allMoves),
    );

  /** Deletes the last of `moves` and what follows it. The board, if it is
   * past them, goes back to the position before them. */
  const handleDeleteMoves = (moves: PointDto[]) => {
    const shown = gameRef.current.moves;
    const inside = startsWithMoves(shown, moves);
    // A search there would note its results on a position that is gone.
    if (inside) {
      stopAutoPlay();
      void stopSearch();
    }
    notebook.deleteMoves(moves, () => {
      if (inside) void showMoves(shown);
      else refreshLine();
    });
    if (inside) void showMoves(moves.slice(0, -1));
    else refreshLine();
  };

  /** The engine's time control, at the top of the Engine tab. */
  const multipvMax = maxMultipv(engineParams);
  const multipv = boardMultipvOn(players);
  const presetBar = (
    <PresetBar
      presets={presets}
      preset={boardPresetOf(players, presets, multipvMax)}
      onSelectPreset={(p) =>
        // A colour set to Manual stays so, and multipv as its switch shows.
        setPlayers((prev) => {
          const next = (s: PlayerSettings): PlayerSettings => {
            const player = playerFromPreset(p, s.externalCommand);
            return {
              ...player,
              manual: s.manual,
              params: withMultipv(player.params, multipv ? multipvMax : 0),
            };
          };
          return [next(prev[0]), next(prev[1])];
        })
      }
      multipv={multipv}
      onMultipvChange={(on) =>
        setPlayers((prev) => {
          const next = (s: PlayerSettings): PlayerSettings => ({
            ...s,
            params: withMultipv(s.params, on ? multipvMax : 0),
          });
          return [next(prev[0]), next(prev[1])];
        })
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
                        : mate.stones
                    }
                    // In Mate mode, only the mate's moves are marked last:
                    // not the game's own, on the mate's base.
                    lastMove={
                      databasePreview
                        ? (databasePreview.moves.at(-1) ?? null)
                        : mate.step === 0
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
                      mate.numberOffset +
                      (lineFirst === game.turn ? 1 : 2)
                    }
                    highlightFirst={
                      shownOverlay === "pv" ||
                      mate.shownRun !== null ||
                      mate.mode
                    }
                    finish={databasePreview ? [] : mate.finish}
                    marks={databasePreview ? [] : marks}
                    hoverStone={
                      databasePreview ? null : mate.hoverStone(humanToMove)
                    }
                    focus={
                      !databasePreview && candidateFocus
                        ? { point: candidateFocus, player: game.turn }
                        : null
                    }
                    onPlay={(pt) => {
                      if (!mate.play(pt)) void applyPlayMove(pt);
                    }}
                    onHoverPoint={setBoardHover}
                  />
                  </div>
                </div>

                <BoardControls
                  canUndo={
                    mate.step !== null
                      ? mate.step > 0
                      : !mate.editing && game.canUndo
                  }
                  canRedo={
                    mate.line !== null && mate.step !== null
                      ? !mate.deviating && mate.step < mate.line.path.length
                      : !mate.editing && game.canRedo
                  }
                  mateLine={mate.mode ? { onClear: mate.clearLine } : null}
                  showNumbers={showNumbers}
                  showForbiddens={showForbiddens}
                  showVariations={showVariations}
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
                          lineView: mate.lineView,
                          onSelectLineView: mate.setLineView,
                          canSolve: mate.solveBlocked === null,
                          solving: mate.solving,
                          solveBlocked: mate.solveBlocked,
                          onSolve: mate.solve,
                          onStop: () => void stopSearch(),
                          placing: mate.placing,
                          onSelectPlacing: mate.setPlacing,
                          canPlace: mate.canPlace,
                          extraStones: mate.extraStones.length,
                          onClearExtraStones: mate.clearExtraStones,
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
                          replaceFirst: gameInfoIsEmpty(notebook.data.rest.game),
                          onReplaceWithPreview: () => {
                            if (databasePreview) {
                              void loadDatabaseGame(databasePreview);
                            }
                          },
                          onAddPreview: () => {
                            if (databasePreview) {
                              addDatabaseGame(databasePreview);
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
                  onToggleVariations={() => setShowVariations((v) => !v)}
                  onSelectBoardColor={setBoardColor}
                  onStartAuto={startEngine}
                  notebook={
                    tab === "notebook"
                      ? {
                          onMate: () => {
                            mate.solveOnEntry();
                            changeTab("mate");
                          },
                          onDatabase: () => changeTab("database"),
                        }
                      : null
                  }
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
                    <TabsTrigger
                      key={id}
                      value={id}
                      className="flex-none px-3 max-lg:px-1.5 max-[840px]:[&>svg]:hidden"
                      onClick={releaseClickFocus}
                    >
                      <Icon />
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="notebook" className="min-h-0 overflow-y-auto">
                  <NotebookPanel
                    moves={game.moves}
                    line={game.allMoves}
                    data={notebook.data}
                    onChangeGame={notebook.setGame}
                    onChangeComment={notebook.setComment}
                    onAnalyze={(moves) => void analyzePosition(moves)}
                    onShowMate={(line) => void showMate(line)}
                    onSelectMoves={(moves) => void showMoves(moves)}
                    onSetMainLine={handleSetMainLine}
                    onDeleteMoves={handleDeleteMoves}
                    onAddVariation={(moves, line) =>
                      void handleAddVariation(moves, line)
                    }
                    file={notebook.file?.path ?? null}
                    changed={notebook.changed}
                    canSave={notebook.canSave}
                    onClose={handleClose}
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
                      mode={mate.form.mode}
                      onSelectMode={(mode) =>
                        mate.setForm((f) => ({ ...f, mode }))
                      }
                      attacker={mate.form.attacker}
                      onSelectAttacker={mate.selectAttacker}
                      showParams={mate.showParams}
                      onToggleParams={mate.setShowParams}
                      paramsChanged={mateParamsChanged(mate.form)}
                      onResetParams={() => mate.setForm(resetMateParams)}
                    />
                  </div>
                  {mate.showParams && (
                    <div className="shrink-0">
                      <MateParams form={mate.form} onChangeForm={mate.setForm} />
                    </div>
                  )}
                  <MatePanel
                    form={mate.form}
                    turn={game.turn}
                    runningSec={mate.solving ? thinkingElapsedSec : null}
                    run={mate.shownRun}
                    line={
                      mate.line !== null && mate.step !== null
                        ? {
                            line: mate.line,
                            step: mate.step,
                            fromOne: mate.lineView === "fromOne",
                          }
                        : null
                    }
                    extraStones={mate.mode ? [] : mate.extraStones}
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
                    result={database.result}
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
                    onLoadMorePlayers={database.loadMorePlayers}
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
        accept=".json,.txt,.tsv,.psq,.renju,application/json,text/plain"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void loadBrowserFile(file);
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
        onLoad={async (text) => {
          if (!(await mayDiscard())) return false;
          return loadPasted(text);
        }}
      />
      <DiscardChangesDialog
        open={answerDiscard !== null}
        onAnswer={(discard) => answerDiscard?.answer(discard)}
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
