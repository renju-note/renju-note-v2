import type {
  DatabaseGameDto,
  ExtraStoneDto,
  MateEndDto,
  PlayerDto,
  PointDto,
  RootAnalysisDto,
  SearchResultDto,
} from "@/engine/types";
import {
  formatWinRate,
  resultMateDistance,
  resultWinRate,
} from "@/lib/evaluation";
import { resultText } from "@/lib/format";
import { mateKey, mateLineKey, type MateLine } from "@/lib/mate";
import { pointToNotation } from "@/lib/points";

/** The notebook file (`crates/app-core/src/notebook.rs`, which describes
 * each property, and its schema in `public/schemas/`). Properties the app
 * does not know come along with the objects they are in: an object that is
 * changed must be copied with them (`{ ...old, … }`) for a file to keep
 * them. */

/** A point as the file has it, such as `H8`. */
export type NotebookPoint = string;

export type NotebookColor = "black" | "white";

export interface Notebook {
  format: "renju-note";
  version: 1;
  game: NotebookGame;
  moves: NotebookPoint[];
  /** Lines besides the game's, each every move from the empty board. */
  variations?: NotebookPoint[][];
  positions: NotebookPosition[];
}

export interface NotebookPlayer {
  name: string;
}

export interface NotebookGame {
  black?: NotebookPlayer;
  white?: NotebookPlayer;
  tournament?: string;
  round?: string;
  date?: string;
  rule?: string;
  opening?: string;
  result?: "black" | "white" | "draw" | "unknown";
  note?: string;
  source?: NotebookSource;
}

export interface NotebookSource {
  /** `renjunet` for RenjuNet's games database. */
  kind: string;
  id?: number;
  alt?: string;
  swap?: string;
  blackTime?: number;
  whiteTime?: number;
}

export interface NotebookPosition {
  /** The moves that lead to the position. */
  moves: NotebookPoint[];
  comment?: string;
  /** One for each name and version of an engine. */
  analyses?: NotebookAnalysis[];
  /** One for each attacker and set of added stones. */
  mates?: NotebookMate[];
}

/** An engine's result, its figures for the side to move. */
export interface NotebookAnalysis {
  engine: { name: string; version: string | null };
  best?: NotebookPoint;
  pv: NotebookPoint[];
  winRate?: number;
  /** Not given for a mate. */
  value?: number;
  /** The plies to a mate, negative when the side to move loses. */
  mateIn?: number;
  nodes: number;
  elapsedMs: number;
  depth: number;
  limits?: { timeMs: number | null; maxNodes: number | null };
  /** UTC, as `Date.toISOString` gives it. */
  analyzedAt?: string;
}

export interface NotebookMate {
  attacker: NotebookColor;
  addedStones: { black: NotebookPoint[]; white: NotebookPoint[] };
  query: {
    mode: "vcf" | "vctDfs" | "vctPns" | "vctDfpns" | "vctAuto";
    limit: number;
    threatLimit: number;
    maxNodes: number | null;
    timeMs: number | null;
    shortest: boolean;
    dropRedundantFour: boolean;
  };
  /** The attacker's move first. */
  line: NotebookPoint[];
  end:
    | { kind: "fours"; first: NotebookPoint; second: NotebookPoint }
    | { kind: "forbidden"; point: NotebookPoint }
    | { kind: "unknown" };
  nodes: number;
  elapsedMs: number;
}

/** What a notebook holds, its positions by key (`positionKey`). Never changed in place: a change gives another object, so
 * that identity tells whether there was one. */
export interface NotebookData {
  /** The file's top level without the properties below. */
  rest: Omit<Notebook, "moves" | "variations" | "positions">;
  /** The game's moves. */
  moves: NotebookPoint[];
  /** The lines besides them (`variations.ts`). */
  variations: NotebookPoint[][];
  positions: Record<string, NotebookPosition>;
}

export const EMPTY_NOTEBOOK: NotebookData = {
  rest: { format: "renju-note", version: 1, game: {} },
  moves: [],
  variations: [],
  positions: {},
};

export function parsePoint(p: NotebookPoint): PointDto {
  return { x: p.charCodeAt(0) - 65, y: Number(p.slice(1)) - 1 };
}

/** The key of the position after `moves`. */
export function positionKey(moves: PointDto[]): string {
  return moves.map(pointToNotation).join(",");
}

/** What a notebook file holds, as `parse` in `notebook.rs` gives it. */
export function openNotebook(notebook: Notebook): NotebookData {
  const { moves, variations = [], positions, ...rest } = notebook;
  return {
    rest,
    moves,
    variations,
    positions: Object.fromEntries(positions.map((p) => [p.moves.join(","), p])),
  };
}

/** The notebook of a game that has only its moves. */
export function notebookOf(moves: PointDto[]): NotebookData {
  return moves.length === 0
    ? EMPTY_NOTEBOOK
    : { ...EMPTY_NOTEBOOK, moves: moves.map(pointToNotation) };
}

export function toNotebook(data: NotebookData): Notebook {
  return {
    ...data.rest,
    moves: data.moves,
    variations: data.variations,
    positions: Object.values(data.positions),
  };
}

/** Whether `text` is JSON, and so a notebook rather than a move list. */
export function looksLikeNotebook(text: string): boolean {
  return text
    .replace(/^\uFEFF/, "")
    .trimStart()
    .startsWith("{");
}

/** The name a notebook is saved under: `file`'s (a path or a name of a text
 * record), as a notebook's. */
export function notebookFileName(file: string | null): string {
  const name = file?.split(/[\\/]/).pop() ?? "";
  return `${name.replace(/\.[^.]*$/, "") || "game"}.renju.json`;
}

function updatePosition(
  data: NotebookData,
  moves: PointDto[],
  update: (p: NotebookPosition) => NotebookPosition,
): NotebookData {
  const key = positionKey(moves);
  const old = data.positions[key] ?? { moves: moves.map(pointToNotation) };
  const next = update(old);
  return next === old
    ? data
    : { ...data, positions: { ...data.positions, [key]: next } };
}

export function withComment(
  data: NotebookData,
  moves: PointDto[],
  comment: string,
): NotebookData {
  return updatePosition(data, moves, (p) =>
    (p.comment ?? "") === comment
      ? p
      : { ...p, comment: comment === "" ? undefined : comment },
  );
}

export function withGame(data: NotebookData, game: NotebookGame): NotebookData {
  return { ...data, rest: { ...data.rest, game } };
}

/** `data` with an engine's result, unless the one kept of the same engine
 * and version has more nodes (`Analysis::supersedes` in `notebook.rs`). */
export function withAnalysis(
  data: NotebookData,
  moves: PointDto[],
  analysis: NotebookAnalysis,
): NotebookData {
  return updatePosition(data, moves, (p) => {
    const all = p.analyses ?? [];
    const at = all.findIndex(
      (a) =>
        a.engine.name === analysis.engine.name &&
        a.engine.version === analysis.engine.version,
    );
    if (at < 0) return { ...p, analyses: [...all, analysis] };
    if (all[at].nodes > analysis.nodes) return p;
    return { ...p, analyses: all.map((a, i) => (i === at ? analysis : a)) };
  });
}

/** A search's result as the notebook keeps it, `null` when it says nothing.
 * `root` is what the search found before the tree, if it did. */
export function analysisOf(
  result: SearchResultDto,
  root: RootAnalysisDto | undefined,
  search: Pick<NotebookAnalysis, "engine" | "elapsedMs" | "limits">,
): NotebookAnalysis | null {
  const winRate = resultWinRate(result, root);
  if (result.best === null && winRate === null) return null;
  const mateIn = resultMateDistance(result, root);
  return {
    engine: search.engine,
    best: result.best ? pointToNotation(result.best) : undefined,
    pv: result.pv.map(pointToNotation),
    winRate: winRate ?? undefined,
    value: mateIn === null ? (result.value ?? undefined) : undefined,
    mateIn: mateIn ?? undefined,
    nodes: result.nodes || root?.nodes || 0,
    elapsedMs: search.elapsedMs,
    depth: result.depth,
    limits: search.limits,
    analyzedAt: new Date().toISOString(),
  };
}

/** The result found last among a position's, for its line in the list. */
export function latestAnalysis(
  position: NotebookPosition | undefined,
): NotebookAnalysis | null {
  const time = (a: NotebookAnalysis) =>
    a.analyzedAt === undefined ? 0 : Date.parse(a.analyzedAt);
  return (position?.analyses ?? []).reduce<NotebookAnalysis | null>(
    (latest, a) => (latest === null || time(a) >= time(latest) ? a : latest),
    null,
  );
}

/** Whose turn it is after `ply` moves. */
export function turnAt(ply: number): PlayerDto {
  return ply % 2 === 0 ? "black" : "white";
}

/** Black's win rate of a result in the position after `ply` moves. */
export function blackWinRate(a: NotebookAnalysis, ply: number): number | null {
  if (a.winRate === undefined) return null;
  return turnAt(ply) === "black" ? a.winRate : 1 - a.winRate;
}

/** A result's evaluation for Black in the position after `ply` moves, in
 * short: its win rate, or the plies to a mate, `M2` for Black's and `-M2`
 * for White's. */
export function blackEvaluation(
  a: NotebookAnalysis,
  ply: number,
): string | null {
  if (a.mateIn !== undefined) {
    const blackMates = a.mateIn > 0 === (turnAt(ply) === "black");
    return `${blackMates ? "" : "-"}M${Math.abs(a.mateIn)}`;
  }
  const rate = blackWinRate(a, ply);
  return rate === null ? null : `${formatWinRate(rate, false)}%`;
}

function extraStones(mate: NotebookMate): ExtraStoneDto[] {
  const of = (player: PlayerDto) =>
    mate.addedStones[player].map((p) => ({ point: parsePoint(p), player }));
  return [...of("black"), ...of("white")];
}

function sameMate(a: NotebookMate, b: NotebookMate): boolean {
  const key = (m: NotebookMate) =>
    mateLineKey(mateKey([], extraStones(m)), m.attacker);
  return key(a) === key(b);
}

function mateOf(line: MateLine): NotebookMate {
  const { query, nodes, elapsedMs } = line.run;
  const stones = (player: PlayerDto) =>
    line.extra
      .filter((s) => s.player === player)
      .map((s) => pointToNotation(s.point));
  const { end } = line;
  return {
    attacker: query.attacker,
    addedStones: { black: stones("black"), white: stones("white") },
    query: {
      mode: query.mode,
      limit: query.limit,
      threatLimit: query.threatLimit,
      maxNodes: query.maxNodes,
      timeMs: query.timeMs,
      shortest: query.shortest,
      dropRedundantFour: query.dropRedundantFour,
    },
    line: line.path.map(pointToNotation),
    end:
      end.kind === "fours"
        ? {
            kind: "fours",
            first: pointToNotation(end.first),
            second: pointToNotation(end.second),
          }
        : end.kind === "forbidden"
          ? { kind: "forbidden", point: pointToNotation(end.point) }
          : { kind: "unknown" },
    nodes,
    elapsedMs,
  };
}

/** A mate kept for the position after `moves`, as the Mate tab walks it. */
export function mateLineOf(moves: PointDto[], mate: NotebookMate): MateLine {
  const extra = extraStones(mate);
  const path = mate.line.map(parsePoint);
  const end: MateEndDto =
    mate.end.kind === "fours"
      ? {
          kind: "fours",
          first: parsePoint(mate.end.first),
          second: parsePoint(mate.end.second),
        }
      : mate.end.kind === "forbidden"
        ? { kind: "forbidden", point: parsePoint(mate.end.point) }
        : { kind: "unknown" };
  return {
    run: {
      movesKey: mateKey(moves, extra),
      ply: moves.length,
      turn: turnAt(moves.length),
      query: { ...mate.query, attacker: mate.attacker },
      answer: { status: "found", path, end },
      nodes: mate.nodes,
      elapsedMs: mate.elapsedMs,
    },
    baseMoves: moves,
    extra,
    path,
    end,
  };
}

/** Every mate of the notebook, by its `mateLineKey`. */
export function mateLines(
  positions: Record<string, NotebookPosition>,
): Record<string, MateLine> {
  const lines: Record<string, MateLine> = {};
  for (const p of Object.values(positions)) {
    if (!p.mates?.length) continue;
    const moves = p.moves.map(parsePoint);
    for (const mate of p.mates) {
      const line = mateLineOf(moves, mate);
      lines[mateLineKey(line.run.movesKey, mate.attacker)] = line;
    }
  }
  return lines;
}

/** `data` with the mate `line`, in place of the one of the same position,
 * attacker and added stones. */
export function withMate(data: NotebookData, line: MateLine): NotebookData {
  const mate = mateOf(line);
  return updatePosition(data, line.baseMoves, (p) => {
    const all = p.mates ?? [];
    return {
      ...p,
      mates: all.some((m) => sameMate(m, mate))
        ? all.map((m) => (sameMate(m, mate) ? mate : m))
        : [...all, mate],
    };
  });
}

/** `data` without the mate of `line`'s position, attacker and added
 * stones. */
export function withoutMate(data: NotebookData, line: MateLine): NotebookData {
  const mate = mateOf(line);
  return updatePosition(data, line.baseMoves, (p) => ({
    ...p,
    mates: p.mates?.filter((m) => !sameMate(m, mate)),
  }));
}

/** Whether nothing is set in a game's metadata: a result set to unknown is
 * not either. */
export function gameInfoIsEmpty(game: NotebookGame): boolean {
  return Object.values(game).every(
    (v) => v === undefined || v === "" || v === "unknown",
  );
}

/** A game's metadata as a comment, for the move where the game is added as a
 * variation: a line for each of what is known. */
export function gameComment(game: NotebookGame): string {
  const result = game.result ?? "unknown";
  return [
    ["Black", game.black?.name],
    ["White", game.white?.name],
    ["Date", game.date],
    ["Tournament", game.tournament],
    ["Round", game.round],
    ["Result", result === "unknown" ? undefined : resultText(result)],
  ]
    .flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []))
    .join("\n");
}

/** The metadata of a game of the database: what the database has of it. */
export function databaseGameInfo(g: DatabaseGameDto): NotebookGame {
  const text = (s: string) => s.trim() || undefined;
  const player = (s: string) => (s.trim() ? { name: s.trim() } : undefined);
  return {
    black: player(g.row.black),
    white: player(g.row.white),
    tournament: text(g.row.tournament),
    round: text(g.row.round),
    date: text(g.row.date),
    rule: text(g.row.rule),
    opening: text(g.opening),
    result: g.row.result === "unknown" ? undefined : g.row.result,
    note: text(g.info),
    source: {
      kind: "renjunet",
      id: g.row.id,
      alt: text(g.alt),
      swap: text(g.swap),
      blackTime: g.blackTime ?? undefined,
      whiteTime: g.whiteTime ?? undefined,
    },
  };
}
