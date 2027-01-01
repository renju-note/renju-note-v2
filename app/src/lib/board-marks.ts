import type { DatabaseNextMoveDto, PlayerDto, PointDto } from "@/engine/types";
import { onlyMove, type AnalysisState } from "@/lib/analyses";
import {
  allMated,
  dotMoveFn,
  formatMateDistance,
  formatWinRate,
  mateDistance,
  resultMateDistance,
  resultWinRate,
} from "@/lib/evaluation";
import { abbreviateNodes, compactCount, formatProbability } from "@/lib/format";
import {
  type BookPosition,
  type OtherMove,
  REPLIES_SHOWN,
} from "@/lib/book";
import type { MateRun } from "@/lib/mate";

export type BoardOverlay = "none" | "eval" | "pv" | "candidates" | "segments";

export const OVERLAY_MENU: { id: BoardOverlay; label: string }[] = [
  { id: "none", label: "None" },
  { id: "eval", label: "Value" },
  { id: "candidates", label: "Policy" },
  { id: "pv", label: "Principal Variation" },
  { id: "segments", label: "Segments" },
];

export const OVERLAY_LABELS: Record<BoardOverlay, string> = {
  none: "None",
  eval: "Value",
  candidates: "Policy",
  pv: "PV",
  segments: "Segments",
};

export interface BoardMark {
  point: PointDto;
  player: PlayerDto;
  text: string;
  sub: string;
  strength: number | null;
  size: number;
  dot: boolean;
  /** Drawn as a pie of these results, clockwise from the top: Black's
   * wins, draws, White's wins. */
  pie?: { black: number; draw: number; white: number };
  /** Drawn in outline in place of a disc: a ring, or a cross for a move to
   * avoid. */
  outline?: "ring" | "cross";
}

export interface OverlayContent {
  line: PointDto[];
  /** Who plays the line's first move. */
  lineFirst: PlayerDto;
  marks: BoardMark[];
}

/** What the board shows: `overlay`, or in its place the mate of `mateRun`
 * (found on the board's position, in the Mate tab) when one is given. */
export function computeOverlayContent(
  overlay: BoardOverlay,
  current: AnalysisState | undefined,
  mateRun: MateRun | undefined,
  turn: PlayerDto,
): OverlayContent {
  if (mateRun?.answer.status === "found") {
    return {
      line: mateRun.answer.path,
      marks: [],
      lineFirst: mateRun.query.attacker,
    };
  }
  const { line, marks, lineFirst } = overlayParts(overlay, current, turn);
  return { line: line ?? [], marks: marks ?? [], lineFirst: lineFirst ?? turn };
}

function overlayParts(
  overlay: BoardOverlay,
  current: AnalysisState | undefined,
  turn: PlayerDto,
): Partial<OverlayContent> {
  const root = current?.root?.analysis;
  switch (overlay) {
    case "none":
    // Drawn from the stones alone (`segmentsView`), not from the search.
    case "segments":
      return {};
    case "pv": {
      const latest = current?.done ?? current?.iterations.at(-1);
      return { line: latest?.result.pv };
    }
    case "candidates": {
      const candidates = root?.candidates ?? [];
      const strength = makeStrengthFn(candidates.map((c) => c.score));
      const marks: BoardMark[] = candidates.map((c, i) => ({
        point: c.point,
        player: turn,
        text: String(i + 1),
        sub: c.policy === undefined ? "" : formatProbability(c.policy),
        strength: strength(c.score),
        size: 1.0,
        dot: false,
      }));
      return { marks };
    }
    case "eval": {
      // The only move is marked in full size, without a value.
      const only = onlyMove(current);
      if (only) {
        return {
          marks: [
            {
              point: only,
              player: turn,
              text: "",
              sub: "",
              strength: 1.0,
              size: 1.0,
              dot: false,
            },
          ],
        };
      }
      // A move that only failed to beat the best has an upper bound for a
      // value: marked `≤`, in grey, and left out of
      // the colour scale; see `dotMoveFn` for the moves drawn as dots.
      const moves = current?.rootMoves ?? [];
      if (moves.length === 0) return { marks: bestMoveMarks(current, turn) };
      const strength = evalStrengthFn(
        moves.filter((m) => !m.upperBound).map((m) => m.value),
      );
      const mostNodes = moves.reduce((acc, m) => Math.max(acc, m.nodes), 0);
      const isDot = dotMoveFn(moves, current?.multipv ?? false);
      // When every move is mated, all are labelled, in the smallest size
      // a labelled mark takes.
      const mated = allMated(moves);
      const marks: BoardMark[] = moves.map((m) => {
        const dot = isDot(m);
        return {
          point: m.point,
          player: turn,
          text: dot ? "" : evalMarkText(m.value, m.winRate, m.upperBound),
          sub: dot ? "" : abbreviateNodes(m.nodes),
          strength: m.upperBound ? null : strength(m.value),
          size: mated ? EVAL_MIN_SIZE : evalSize(m.nodes, mostNodes),
          dot,
        };
      });
      return { marks };
    }
  }
}

/** An eval mark's text: the mate distance for a mate, else the win rate. */
function evalMarkText(
  value: number,
  winRate: number,
  upperBound: boolean,
): string {
  const mate = mateDistance(value);
  if (mate === null) return formatWinRate(winRate, upperBound);
  const bare = formatMateDistance(mate);
  return upperBound ? `≤${bare}` : bare;
}

const EVAL_MIN_SIZE = 0.5;

/** The eval overlay's colour falls by 1/e per this much value below the
 * best move's: the few moves near the best stand out, the rest fade. */
const EVAL_STRENGTH_SCALE = 100;

const EVAL_SIZE_CURVE = 4;

function evalSize(nodes: number, mostNodes: number): number {
  if (mostNodes <= 0) return 1.0;
  const t = Math.min(
    1,
    Math.max(0, Math.log(nodes + 1) / Math.log(mostNodes + 1)),
  );
  return EVAL_MIN_SIZE + (1 - EVAL_MIN_SIZE) * Math.pow(t, EVAL_SIZE_CURVE);
}

/** 1 at the best of `values`, falling exponentially below it. */
function evalStrengthFn(values: number[]): (v: number) => number {
  if (values.length === 0) return () => 1.0;
  const best = Math.max(...values);
  return (v) => Math.exp(-(best - v) / EVAL_STRENGTH_SCALE);
}

function makeStrengthFn(values: number[]): (v: number) => number {
  if (values.length === 0) return () => 1.0;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return (v) => (hi > lo ? (v - lo) / (hi - lo) : 1.0);
}

/**
 * Without root moves (a search that ended at the root on a mate), the eval
 * overlay marks the best move alone with the result's mate distance, or
 * else its win rate.
 */
function bestMoveMarks(
  current: AnalysisState | undefined,
  turn: PlayerDto,
): BoardMark[] {
  const latest = current?.done ?? current?.iterations.at(-1);
  const best = latest?.result.best;
  if (!latest || !best) return [];
  const root = current?.root?.analysis;
  const mate = resultMateDistance(latest.result, root);
  const rate = resultWinRate(latest.result, root);
  const text =
    mate !== null
      ? formatMateDistance(mate)
      : rate !== null
        ? formatWinRate(rate, false)
        : null;
  if (text === null) return [];
  const nodes = latest.result.nodes || root?.nodes || 0;
  return [
    {
      point: best,
      player: turn,
      text,
      sub: abbreviateNodes(nodes),
      strength: 1.0,
      size: 1.0,
      dot: false,
    },
  ];
}

/** A next move played in fewer than this share of the position's games is
 * a dot. */
export const DATABASE_DOT_SHARE = 0.01;

/** The games database's next moves as board marks: pies of their results,
 * sized by their number of games (the most played in full size), with the
 * number of games; a move rarely played is a dot. */
export function databaseMarks(
  nextMoves: DatabaseNextMoveDto[],
  turn: PlayerDto,
): BoardMark[] {
  const total = nextMoves.reduce((acc, m) => acc + m.games, 0);
  const most = nextMoves.reduce((acc, m) => Math.max(acc, m.games), 0);
  return nextMoves.map((m) => {
    const dot = m.games < total * DATABASE_DOT_SHARE;
    return {
      point: m.point,
      player: turn,
      text: dot ? "" : compactCount(m.games),
      sub: "",
      strength: null,
      // By area: the square root of the share of the most played move's.
      size: dot ? 1.0 : 0.45 + 0.55 * Math.sqrt(m.games / most),
      dot,
      pie: dot
        ? undefined
        : { black: m.blackWins, draw: m.draws, white: m.whiteWins },
    };
  });
}

/** The mark of a winner's move in the playbook: the proven one a full disc,
 * the others smaller and the fainter the less is known of their win: a disc
 * with a mate, a ring for one that only looks winning, and a cross for one
 * without a win in sight. */
export function winnerMoveMark(
  point: PointDto,
  player: PlayerDto,
  verdict: "proven" | OtherMove["verdict"],
): BoardMark {
  const mark = { point, player, text: "", sub: "", strength: null, dot: false };
  switch (verdict) {
    case "proven":
      return { ...mark, strength: 1, size: 0.9 };
    case "mate":
      return { ...mark, strength: 0.7, size: 0.6 };
    case "good":
      return { ...mark, size: 0.4, outline: "ring" };
    case "none":
      return { ...mark, size: 0.5, outline: "cross" };
  }
}

/** The playbook's moves as board marks: the winner's move and the others that
 * look good (`winnerMoveMark`), or the replies to it that need an answer, each
 * with how many positions the winner then has to know. The more, the stronger
 * the mark. */
export function bookMarks(
  book: BookPosition | null,
  turn: PlayerDto,
): BoardMark[] {
  const mark = (point: PointDto, text: string, strength: number, sub = "") => ({
    point,
    player: turn,
    text,
    sub,
    strength,
    size: 0.9,
    dot: false,
  });
  switch (book?.kind) {
    case "start":
      return book.moves.map(({ point }) => mark(point, "", 0.5));
    case "win":
      return [
        winnerMoveMark(book.move.point, turn, "proven"),
        ...(book.choice?.others ?? []).map(({ point, verdict }) =>
          winnerMoveMark(point, turn, verdict),
        ),
      ];
    case "replies": {
      const shown = book.moves.slice(0, REPLIES_SHOWN);
      const hardest = shown[0]?.difficulty ?? null;
      if (hardest !== null) {
        return shown.map(({ point, difficulty, positions }) =>
          mark(
            point,
            (difficulty ?? 0).toFixed(1),
            (difficulty ?? 0) / Math.max(hardest, 1),
            compactCount(positions),
          ),
        );
      }
      const most = shown[0]?.positions ?? 1;
      return shown.map(({ point, positions }) =>
        mark(point, compactCount(positions), positions / most),
      );
    }
    default:
      return [];
  }
}
