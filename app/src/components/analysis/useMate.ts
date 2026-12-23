import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { MateLineView } from "@/components/board/BoardControls";
import type { AnimationSource } from "@/components/file/AnimationDialog";
import type { EngineClient } from "@/engine/client";
import {
  mateFinishSegments,
  mateKey,
  mateLineKey,
  mateLineSetup,
  type EngineReportDto,
  type ExtraStoneDto,
  type GameSnapshotDto,
  type MateLine,
  type MateQueryDto,
  type MateRun,
  type PlayerDto,
  type PointDto,
  type SetupDto,
  type StoneDto,
} from "@/engine/types";
import {
  DEFAULT_MATE_FORM,
  mateQueryOf,
  type MateAttacker,
  type MateForm,
} from "./MatePanel";
import { errorText } from "@/lib/error-text";

export type MateReport = Extract<EngineReportDto, { kind: "mate" }>;

/** What the Mate tab needs of the app's running call. */
export interface MateThinking {
  kind: "search" | "mate";
  /** A call in Mate mode after the defender left the mate line. */
  deviation?: boolean;
}

/** Asks quintet `query` on the position after `moves` with `setup`; the
 * answer goes to `onMate`. */
export type StartMateCall = (
  query: MateQueryDto,
  moves: PointDto[],
  setup: SetupDto,
  onMate: (report: MateReport) => void,
  deviation?: boolean,
) => Promise<void>;

export type NavKind = "first" | "undo" | "redo" | "last";

/** A game and the board's place in it, given back later. */
interface SavedBoard {
  moves: PointDto[];
  ply: number;
}

export interface MateDeps {
  client: EngineClient;
  game: GameSnapshotDto;
  gameRef: { readonly current: GameSnapshotDto };
  /** Shows `next` on the board. */
  showGame: (next: GameSnapshotDto) => void;
  setStatus: (status: string) => void;
  /** Whether the Mate tab is shown. */
  active: boolean;
  thinking: MateThinking | null;
  thinkingRef: { readonly current: MateThinking | null };
  stopSearch: () => Promise<void>;
  startMateCall: StartMateCall;
  /** The mates found, kept in the notebook, by their base (its moves and
   * stones added) and attacker (`mateLineKey`): Mate mode comes back on a
   * base and attacker that has one. */
  lines: Record<string, MateLine>;
  /** Keeps a mate for its base and attacker. */
  keepLine: (line: MateLine) => void;
  /** Drops the mate of `line`'s base and attacker. */
  dropLine: (line: MateLine) => void;
}

function samePoint(a: PointDto, b: PointDto): boolean {
  return a.x === b.x && a.y === b.y;
}

/** The step of `kind` from `step` on a line of `length` moves. */
export function navTarget(kind: NavKind, step: number, length: number): number {
  switch (kind) {
    case "first":
      return 0;
    case "undo":
      return step - 1;
    case "redo":
      return step + 1;
    case "last":
      return length;
  }
}

/**
 * The Mate tab: the solver's form and answers, the mates kept by position
 * and attacker, Mate mode walking one of them on the board, and the stones
 * added to the position.
 *
 * Two things take the board over from the game:
 * - The stones added, one set kept apart from the game. In the Mate tab they
 *   are on the board over whatever position it shows, and the board's moves
 *   stay as they are while there are any; other tabs show the game without
 *   them.
 * - Mate mode: the board and the arrows walk a mate line from its base. On
 *   leaving it the board gets back the game it had on entering it.
 */
export function useMate({
  client,
  game,
  gameRef,
  showGame,
  setStatus,
  active,
  thinking,
  thinkingRef,
  stopSearch,
  startMateCall,
  lines,
  keepLine,
  dropLine,
}: MateDeps) {
  const [form, setForm] = useState<MateForm>(DEFAULT_MATE_FORM);
  /** The Mate tab shows the solver's parameters under its top row. */
  const [showParams, setShowParams] = useState(false);
  /** How Mate mode shows the mate on the board. */
  const [lineView, setLineView] = useState<MateLineView>("fromOne");
  /** The latest Solve. */
  const [run, setRun] = useState<MateRun | null>(null);

  /** The mate line Mate mode walks; `null` outside Mate mode. */
  const [line, setLineState] = useState<MateLine | null>(null);
  const lineRef = useRef<MateLine | null>(null);
  const setLine = useCallback((next: MateLine | null) => {
    lineRef.current = next;
    setLineState(next);
  }, []);
  /** The board as it was on entering Mate mode. */
  const modeReturnRef = useRef<SavedBoard | null>(null);
  /** Leaving Mate mode, until the board is given back. */
  const exitingRef = useRef(false);

  const [extraStones, setExtraStonesState] = useState<ExtraStoneDto[]>([]);
  const extraStonesRef = useRef<ExtraStoneDto[]>([]);
  const setExtraStones = useCallback((next: ExtraStoneDto[]) => {
    extraStonesRef.current = next;
    setExtraStonesState(next);
  }, []);
  /** The board as it was before the stones added were put on it, given
   * back when they are taken off. `null` while they are not on the board. */
  const editReturnRef = useRef<SavedBoard | null>(null);
  /** The latest edit of the board's added stones: an older one's snapshot
   * is let go. */
  const editSeqRef = useRef(0);
  /** The colour a click on the board adds, outside Mate mode; `null` when
   * clicks play moves. */
  const [placing, setPlacing] = useState<PlayerDto | null>(null);

  const mode = line !== null;
  const busy = thinking !== null;

  /** A snapshot of the board, shown unless `isCurrent` says it is stale. */
  const show = useCallback(
    async (
      snapshot: Promise<GameSnapshotDto>,
      isCurrent: () => boolean = () => true,
    ): Promise<boolean> => {
      try {
        const next = await snapshot;
        if (!isCurrent()) return false;
        showGame(next);
        return true;
      } catch (err) {
        if (isCurrent()) setStatus(errorText(err));
        return false;
      }
    },
    [setStatus, showGame],
  );

  // --- Mate mode ---

  /** Puts `mateLine` on the board, `step` moves past its base. */
  const goto = useCallback(
    async (mateLine: MateLine, step: number) => {
      await stopSearch();
      await show(
        client.gameSnapshot(
          [...mateLine.baseMoves, ...mateLine.path],
          mateLine.baseMoves.length + step,
          mateLineSetup(mateLine),
        ),
      );
    },
    [client, show, stopSearch],
  );

  const enterMode = useCallback(
    (mateLine: MateLine) => {
      if (lineRef.current !== null) return;
      const g = gameRef.current;
      modeReturnRef.current = { moves: [...g.allMoves], ply: g.moves.length };
      setLine(mateLine);
      setPlacing(null);
      void goto(mateLine, 0);
    },
    [gameRef, goto, setLine],
  );

  /** Out of Mate mode: the board gets back the game it had on entering it,
   * at the same move, with the stones added. */
  const exitMode = useCallback(async () => {
    if (lineRef.current === null) return;
    exitingRef.current = true;
    setLine(null);
    const saved = modeReturnRef.current;
    try {
      if (thinkingRef.current?.kind === "mate") await stopSearch();
      if (!saved) return;
      const next = await client.gameSnapshot(saved.moves, saved.ply, {
        stones: extraStonesRef.current,
      });
      // Done before the board changes: its effects see Mate mode left.
      exitingRef.current = false;
      showGame(next);
    } catch (err) {
      setStatus(errorText(err));
    } finally {
      exitingRef.current = false;
      // Not before the board is given back: until then it is the game's own.
      if (modeReturnRef.current === saved) modeReturnRef.current = null;
    }
  }, [client, setLine, setStatus, showGame, stopSearch, thinkingRef]);

  /** A move on the board in Mate mode: on the mate line, it walks the line.
   * Off it, the solver is asked for the mate that follows the defender's
   * move, or that starts with the attacker's; the line is updated from there
   * when there is one, and the move taken back when there is none. */
  const playInMode = useCallback(
    async (p: PointDto) => {
      const mateLine = lineRef.current;
      if (!mateLine || thinkingRef.current) return;
      const setup = mateLineSetup(mateLine);
      const before = [...gameRef.current.moves];
      const step = before.length - mateLine.baseMoves.length;
      if (step < 0) return;
      const expected = mateLine.path[step];
      if (expected && samePoint(expected, p)) {
        await goto(mateLine, step + 1);
        return;
      }
      const stillOn = () => lineRef.current === mateLine;
      const played = await show(
        client.playMove(before, p.x, p.y, setup),
        stillOn,
      );
      if (!played) return;
      // The attacker's move: the mates that start with it, on the position
      // before it. The defender's: any mate after it.
      const attacking = step % 2 === 0;
      const onMate = (report: MateReport) => {
        if (!stillOn()) return;
        if (report.answer.status === "found") {
          const rest = attacking
            ? report.answer.path
            : [p, ...report.answer.path];
          const updated: MateLine = {
            ...mateLine,
            path: [...mateLine.path.slice(0, step), ...rest],
            end: report.answer.end,
          };
          setLine(updated);
          keepLine(updated);
          void goto(updated, step + 1);
        } else {
          toast.error(
            attacking
              ? "No mate starts with the move"
              : "No mate found after the move",
            {
              description:
                report.answer.status === "unknown"
                  ? "The budget ran out; the move is taken back"
                  : "The move is taken back",
            },
          );
          void goto(mateLine, step);
        }
      };
      void startMateCall(
        { ...mateLine.run.query, first: attacking ? p : null },
        attacking ? before : gameRef.current.moves,
        setup,
        onMate,
        true,
      );
    },
    [
      client,
      gameRef,
      goto,
      keepLine,
      setLine,
      show,
      startMateCall,
      thinkingRef,
    ],
  );

  /** Clear in Mate mode: the mate is dropped for its base and attacker, and
   * Mate mode does not come back on it. */
  const clearLine = useCallback(() => {
    const mateLine = lineRef.current;
    if (mateLine === null) return;
    dropLine(mateLine);
    setRun(null);
    void exitMode();
  }, [dropLine, exitMode]);

  // --- The stones added ---

  /** Sets the stones added, the board then showing the game's position with
   * them; with none left, the game back as it was before the first. */
  const editExtraStones = useCallback(
    async (next: ExtraStoneDto[]) => {
      if (editReturnRef.current === null) {
        // Not on the board: nothing to give back.
        if (next.length === 0) {
          setExtraStones(next);
          return;
        }
        const g = gameRef.current;
        editReturnRef.current = { moves: [...g.allMoves], ply: g.ply };
      }
      const saved = editReturnRef.current;
      const seq = ++editSeqRef.current;
      setExtraStones(next);
      const shown = await show(
        next.length === 0
          ? client.gameSnapshot(saved.moves, saved.ply)
          : client.gameSnapshot(saved.moves.slice(0, saved.ply), saved.ply, {
              stones: next,
            }),
        () => seq === editSeqRef.current,
      );
      if (shown && next.length === 0) editReturnRef.current = null;
    },
    [client, gameRef, setExtraStones, show],
  );

  /** Takes the stones added off the board, the game back as it was, while
   * keeping them for the Mate tab's return. */
  const takeExtraStonesOff = useCallback(async () => {
    const saved = editReturnRef.current;
    if (saved === null) return;
    const seq = ++editSeqRef.current;
    const shown = await show(
      client.gameSnapshot(saved.moves, saved.ply),
      () => seq === editSeqRef.current,
    );
    if (shown) editReturnRef.current = null;
  }, [client, show]);

  /** A click on the board while adding stones of `color`: a stone of that
   * colour on an empty point, or taken away from where one was added; on a
   * stone added of the other colour, that colour. */
  const placeExtraStone = useCallback(
    (p: PointDto, color: PlayerDto) => {
      const current = extraStonesRef.current;
      const at = current.find((s) => samePoint(s.point, p));
      const rest = at ? current.filter((s) => s !== at) : current;
      if (!at && gameRef.current.stones.some((s) => samePoint(s.point, p))) {
        return;
      }
      void editExtraStones(
        at?.player === color ? rest : [...rest, { point: p, player: color }],
      );
    },
    [editExtraStones, gameRef],
  );

  const clearExtraStones = useCallback(() => {
    setPlacing(null);
    void editExtraStones([]);
  }, [editExtraStones]);

  // --- The position shown ---

  /** The key of the board's position: with the stones added. */
  const currentKey = mateKey(game.moves, extraStones);
  /** Outside Mate mode, the attacker the Mate tab asks for. */
  const attacker: PlayerDto =
    form.attacker === "auto" ? game.turn : form.attacker;
  /** The stones added are on the board outside Mate mode: the board's
   * moves stay. */
  const editing = active && !mode && extraStones.length > 0;
  /** The board's snapshot has the stones added: no edit is under way. */
  const boardHasExtras =
    game.stones.filter((s) => s.moveNumber === 0).length === extraStones.length;

  // The Mate tab with stones added that are not on the board (the tab
  // entered, or a game loaded): they are put on the position shown. Those
  // on the game's stones are taken away.
  useEffect(() => {
    if (
      !active ||
      mode ||
      busy ||
      extraStones.length === 0 ||
      editReturnRef.current !== null ||
      exitingRef.current
    ) {
      return;
    }
    const taken = gameRef.current.stones;
    const free = extraStones.filter(
      (e) => !taken.some((s) => samePoint(s.point, e.point)),
    );
    const n = extraStones.length - free.length;
    if (n > 0) {
      toast.info(
        n === 1
          ? "An added stone was on a stone of the game: it is taken away"
          : `${n} added stones were on stones of the game: they are taken away`,
      );
    }
    void editExtraStones(free);
    // `game`: a board given back or loaded reruns it.
  }, [active, busy, editExtraStones, extraStones, game, gameRef, mode]);

  // The Mate tab on a position and attacker that has a mate kept: Mate
  // mode on it.
  useEffect(() => {
    if (!active || mode || busy || !boardHasExtras || exitingRef.current) {
      return;
    }
    const kept = lines[mateLineKey(currentKey, attacker)];
    if (kept) enterMode(kept);
  }, [
    active,
    attacker,
    boardHasExtras,
    busy,
    currentKey,
    enterMode,
    lines,
    mode,
  ]);

  // --- Solve ---

  const query = mateQueryOf(form, game.turn);
  /** Why Solve is off, or `null`. */
  const solveBlocked =
    game.outcome !== null
      ? "The game is over"
      : typeof query === "string"
        ? query
        : busy
          ? "Wait for the running search to end"
          : null;

  /** Solve: a mate found is kept for this position and attacker, with the
   * stones added, and Mate mode starts on it from the effect above while
   * they are still the Mate tab's. */
  const solve = useCallback(() => {
    if (typeof query === "string") return;
    const g = gameRef.current;
    const moves = [...g.moves];
    const extra = [...extraStonesRef.current];
    const key = mateKey(moves, extra);
    void startMateCall(query, moves, { stones: extra }, (report) => {
      const found: MateRun = {
        movesKey: key,
        ply: g.ply,
        turn: g.turn,
        query: report.query,
        answer: report.answer,
        nodes: report.nodes,
        elapsedMs: report.elapsedMs,
      };
      setRun(found);
      if (report.answer.status === "found") {
        keepLine({
          run: found,
          baseMoves: moves,
          extra,
          path: report.answer.path,
          end: report.answer.end,
        });
      }
    });
  }, [gameRef, keepLine, query, startMateCall]);

  /** Solve is to start once the Mate tab is entered (`solveOnEntry`). */
  const solvePendingRef = useRef(false);

  /** Has the Mate tab, entered next, start Solve on the board's position. */
  const solveOnEntry = useCallback(() => {
    solvePendingRef.current = true;
  }, []);

  // The Mate tab entered to solve: once the stones added are on the board,
  // unless Mate mode comes back on a mate kept, or Solve is off.
  useEffect(() => {
    if (!solvePendingRef.current || !active || busy || !boardHasExtras) return;
    solvePendingRef.current = false;
    if (mode || lines[mateLineKey(currentKey, attacker)]) return;
    if (solveBlocked === null) solve();
  }, [
    active,
    attacker,
    boardHasExtras,
    busy,
    currentKey,
    lines,
    mode,
    solve,
    solveBlocked,
  ]);

  /** A new attacker: Mate mode on another one ends, and comes back on the
   * one chosen if a mate is kept for it. On the same one (Auto and its
   * colour), it stays as it is. */
  const selectAttacker = useCallback(
    (next: MateAttacker) => {
      setForm((f) => ({ ...f, attacker: next }));
      const mateLine = lineRef.current;
      if (mateLine === null) return;
      const chosen = next === "auto" ? mateLine.run.turn : next;
      if (chosen !== mateLine.run.query.attacker) void exitMode();
    },
    [exitMode],
  );

  // --- The board ---

  /** In Mate mode, the moves the board has gone past the base. */
  const step = line !== null ? game.moves.length - line.baseMoves.length : null;
  /** The solver answers a defender's move off the line. */
  const deviating = mode && thinking?.deviation === true;
  /** In the Mate tab outside Mate mode, the latest Solve when it is on the
   * board's position and attacker. */
  const shownRun =
    active &&
    run !== null &&
    !mode &&
    run.movesKey === currentKey &&
    run.query.attacker === attacker
      ? run
      : null;

  /** The arrows (and their keys) in the Mate tab: in Mate mode they walk the
   * mate line from its base; with stones added, they are off. `null` when
   * they walk the game's moves as usual. */
  const navigate = useCallback(
    (kind: NavKind): boolean | null => {
      const mateLine = lineRef.current;
      if (mateLine === null)
        return editReturnRef.current !== null ? false : null;
      const at = gameRef.current.moves.length - mateLine.baseMoves.length;
      const target = navTarget(kind, at, mateLine.path.length);
      if (target < 0 || target > mateLine.path.length || target === at) {
        return false;
      }
      // While the solver answers, the board can only go back.
      if (thinkingRef.current?.deviation === true && target >= at) return false;
      void goto(mateLine, target);
      return true;
    },
    [gameRef, goto, thinkingRef],
  );

  /** A click on the board, if the Mate tab takes it: true unless it plays a
   * move of the game. */
  const play = useCallback(
    (p: PointDto): boolean => {
      if (lineRef.current !== null) {
        void playInMode(p);
        return true;
      }
      if (!active) return false;
      if (placing !== null) {
        // Adding stones: a click never plays a move.
        if (!busy) placeExtraStone(p, placing);
        return true;
      }
      return editing;
    },
    [active, busy, editing, placeExtraStone, placing, playInMode],
  );

  /** Stones can be added: in the Mate tab outside Mate mode, nothing
   * running. */
  const canPlace = active && !mode && !busy;

  /** In Mate mode on a mate of an attacker not to move on its base, the
   * pass after the base: one more in the moves' numbers. */
  const linePass =
    line !== null && line.run.query.attacker !== line.run.turn ? 1 : 0;
  /** With the mate numbered from 1: the plies before its first move, off
   * the numbers of its moves. */
  const numberShift =
    line !== null && lineView === "fromOne"
      ? line.baseMoves.length + linePass
      : 0;
  /** The board's stones as numbered: with the mate numbered from 1, the
   * game's own moves have none. */
  const stones = useMemo((): StoneDto[] => {
    if (numberShift === 0 || line === null) return game.stones;
    const base = line.baseMoves.length;
    return game.stones.map((s) => ({
      ...s,
      moveNumber: s.moveNumber <= base ? 0 : s.moveNumber - numberShift,
    }));
  }, [game.stones, line, numberShift]);

  /** In Mate mode, the rest of the mate line from the board's position:
   * nothing while the solver answers a move off the line, and only its next
   * move with Next move. `null` outside Mate mode. */
  const rest = useMemo(
    () =>
      line === null || step === null
        ? null
        : deviating
          ? []
          : line.path.slice(step, lineView === "next" ? step + 1 : undefined),
    [deviating, line, lineView, step],
  );

  /** The mate's finish, when the board shows the moves up to it. */
  const finish = useMemo(() => {
    if (line !== null && step !== null) {
      // With Next move, only once its next move is the last.
      if (deviating) return [];
      if (lineView === "next" && step < line.path.length - 1) return [];
      const base = line.baseMoves.length;
      return mateFinishSegments(
        game.stones.filter((s) => s.moveNumber <= base),
        line.path,
        line.run.query.attacker,
        line.end,
      );
    }
    return shownRun?.answer.status === "found"
      ? mateFinishSegments(
          game.stones,
          shownRun.answer.path,
          shownRun.query.attacker,
          shownRun.answer.end,
        )
      : [];
  }, [deviating, game.stones, line, lineView, shownRun, step]);

  /** The stone shown under the cursor: the colour being added, or else the
   * side to move when `playable` (a human's move may be played) and the
   * board's moves are not held. */
  const hoverStone = (playable: boolean): PlayerDto | null =>
    active && !mode && placing !== null
      ? canPlace
        ? placing
        : null
      : playable && !editing && !(mode && busy)
        ? game.turn
        : null;

  /** Save animation's moves: in Mate mode, the game's moves up to the mate
   * line's base and the mate line after them, the mate line offered first;
   * else all the game's moves, with the stones added on the board. */
  const animationSource = (): AnimationSource => {
    if (line !== null) {
      const moves = [...line.baseMoves, ...line.path];
      const setup = mateLineSetup(line);
      return {
        moves,
        extra: setup.stones,
        passAt: setup.passAt,
        from: line.baseMoves.length,
        to: moves.length,
      };
    }
    return {
      moves: game.allMoves,
      extra: editing ? extraStones : [],
      from: 0,
      to: game.allMoves.length,
    };
  };

  // --- The tab and the game ---

  /** Leaving the Mate tab: the solver stops, Mate mode ends and the stones
   * added come off the board, kept for the tab's return. */
  const leave = useCallback(() => {
    solvePendingRef.current = false;
    if (thinkingRef.current?.kind === "mate") void stopSearch();
    setPlacing(null);
    void exitMode().then(takeExtraStonesOff);
  }, [exitMode, stopSearch, takeExtraStonesOff, thinkingRef]);

  /** Has the Mate tab, entered next, come back on `mateLine`, a mate kept:
   * its attacker and added stones are the tab's. The board is on its base. */
  const recall = useCallback(
    (mateLine: MateLine) => {
      const { query, turn } = mateLine.run;
      setForm((f) => ({
        ...f,
        attacker: query.attacker === turn ? "auto" : query.attacker,
      }));
      setExtraStones(mateLine.extra);
    },
    [setExtraStones],
  );

  /** A game loaded or reset takes the board's place: Mate mode ends without giving the board back, and the stones added are
   * put on the new position while in the Mate tab. */
  const forgetGame = useCallback(() => {
    setRun(null);
    setLine(null);
    modeReturnRef.current = null;
    editSeqRef.current++;
    editReturnRef.current = null;
  }, [setLine]);

  return {
    form,
    setForm,
    showParams,
    setShowParams,
    lineView,
    setLineView,
    currentKey,
    mode,
    line,
    step,
    deviating,
    shownRun,
    extraStones,
    editing,
    placing,
    setPlacing,
    canPlace,
    solveBlocked,
    solving: thinking?.kind === "mate",
    solve,
    solveOnEntry,
    selectAttacker,
    clearLine,
    clearExtraStones,
    navigate,
    play,
    stones,
    rest,
    finish,
    /** In Mate mode, what the next move's number is off the game's ply. */
    numberOffset: linePass - numberShift,
    hoverStone,
    animationSource,
    leave,
    recall,
    forgetGame,
  };
}

export type MateState = ReturnType<typeof useMate>;
