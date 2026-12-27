/** Wire protocol types matching `crates/app-core/src/protocol.rs`. */

export interface PointDto {
  x: number;
  y: number;
}

export type PlayerDto = "black" | "white";

export type OutcomeDto = { kind: "win"; winner: PlayerDto } | { kind: "draw" };

export interface StoneDto {
  point: PointDto;
  player: PlayerDto;
  moveNumber: number;
}

/** No stone added, and no pass. */
export const NO_SETUP: SetupDto = { stones: [] };

/** A stone put on the board outside the moves: the Mate tab's edits of
 * the position. Snapshots list them first, as stones numbered 0. */
export interface ExtraStoneDto {
  point: PointDto;
  player: PlayerDto;
}

/** What a position has besides its moves: stones added before the first
 * move, and a pass after `passAt` moves (the Mate tab's mate of an attacker
 * not to move, laid on the board). */
export interface SetupDto {
  stones: ExtraStoneDto[];
  passAt?: number | null;
}

export interface GameSnapshotDto {
  stones: StoneDto[];
  moves: PointDto[];
  allMoves: PointDto[];
  ply: number;
  turn: PlayerDto;
  lastMove: PointDto | null;
  forbiddens: PointDto[];
  /** The side to move's only move, blocking the opponent's four. */
  fourBlock: PointDto | null;
  outcome: OutcomeDto | null;
  canUndo: boolean;
  canRedo: boolean;
}

export interface NodeSplitDto {
  /** The tree's inner nodes. */
  tree: number;
  /** The quiescence search, the tree's leaves included. */
  quiescence: number;
  mate: number;
  /** Of `quiescence`, the tree's leaves. */
  leaves: number;
}

export type MateKindDto = "vcf" | "vct";

export type MateEndDto =
  | { kind: "fours"; first: PointDto; second: PointDto }
  | { kind: "forbidden"; point: PointDto }
  | { kind: "unknown" };

export type MateAnswerDto =
  | { status: "found"; path: PointDto[]; end: MateEndDto }
  | { status: "none" }
  | { status: "unknown" };

export interface RootCandidateDto {
  point: PointDto;
  score: number;
  /** The move's probability among the candidates, 0 to 1; absent from an
   * engine that does not send it. */
  policy?: number;
}

export interface RootAnalysisDto {
  mate: MateAnswerDto;
  mateKind: MateKindDto | null;
  threat: MateAnswerDto;
  threatKind: MateKindDto | null;
  defences: PointDto[];
  candidates: RootCandidateDto[];
  nodes: number;
}

export interface RootMoveDto {
  point: PointDto;
  depth: number;
  value: number;
  winRate: number;
  upperBound: boolean;
  nodes: number;
  split: NodeSplitDto;
}

export interface SearchResultDto {
  best: PointDto | null;
  pv: PointDto[];
  nodes: number;
  split: NodeSplitDto;
  depth: number;
  value: number | null;
  winRate: number | null;
}

export type EngineReportDto =
  | { kind: "failed"; id: number; error: string }
  /** The engine that searches, before what it finds; the version is null
   * when it does not tell. */
  | { kind: "engine"; id: number; name: string; version: string | null }
  | {
      kind: "root";
      id: number;
      analysis: RootAnalysisDto;
      elapsedMs: number;
    }
  | { kind: "rootMoves"; id: number; moves: RootMoveDto[] }
  | {
      kind: "progress";
      id: number;
      result: SearchResultDto;
      elapsedMs: number;
    }
  | {
      kind: "done";
      id: number;
      result: SearchResultDto;
      elapsedMs: number;
    }
  | {
      kind: "mate";
      id: number;
      query: MateQueryDto;
      answer: MateAnswerDto;
      nodes: number;
      elapsedMs: number;
    };

/** quintet's solve modes (`crates/app-core/src/mate.rs`). */
export type SolveModeDto = "vcf" | "vctDfs" | "vctPns" | "vctDfpns" | "vctAuto";

/** One direct question for quintet's mate solver. */
export interface MateQueryDto {
  mode: SolveModeDto;
  attacker: PlayerDto;
  limit: number;
  threatLimit: number;
  maxNodes: number | null;
  timeMs: number | null;
  /** The mate proven at the smallest limit, at the cost of further searches. */
  shortest: boolean;
  /** Drop the attacker's fours the mate does not need from the path. */
  dropRedundantFour: boolean;
  /** Only the mates that start with this attacker's move; none for any. */
  first?: PointDto | null;
}

export interface PresetDto {
  name: string;
  label: string;
  summary: string;
  turnMs: number;
  fraction: number;
  maxNodes: number;
  /** The search parameters the preset changes from their defaults. */
  params: ParamOverrides;
}

export interface EngineParamDto {
  name: string;
  group: string;
  summary: string;
  defaultValue: number;
  max: number;
}

/** A player's changed search parameters, by name. */
export type ParamOverrides = Record<string, number>;

export interface RecordDto {
  label: string;
  moves: PointDto[];
}

export interface StartupArgsDto {
  moves: string | null;
  open: string | null;
  external: string | null;
  preset: string | null;
  overlay: string | null;
}

export type EngineKind = "alphabeta" | "external";

/** A game's result in the games database (`crates/app-core/src/database`). */
export type GameResultDto = "black" | "white" | "draw" | "unknown";

export interface DatabaseRuleDto {
  id: number;
  name: string;
  /** RenjuNet's: 1 for Renju's opening rules, 2 for Gomoku's. */
  category: number;
  games: number;
}

/** What the games database holds, once opened. */
export interface DatabaseInfoDto {
  /** The file's own date. */
  date: string;
  games: number;
  players: number;
  tournaments: number;
  /** The positions indexed. */
  positions: number;
  /** Games cut short at a point played twice. */
  truncated: number;
  /** Games left out. */
  skipped: number;
  rules: DatabaseRuleDto[];
  /** The years games were played in, oldest first. */
  years: number[];
}

/** A search of the games database: every condition given must hold; an
 * empty one always does. */
export interface DatabaseQueryDto {
  /** The games that reach this position, in any order and orientation. */
  position: PointDto[] | null;
  /** Players who each played the game, in either colour. */
  playerIds: number[];
  /** Players who each played the game with Black. */
  blackIds: number[];
  /** Players who each played the game with White. */
  whiteIds: number[];
  /** Any of these tournaments. */
  tournamentIds: number[];
  /** Words each found in a player's or the tournament's name. */
  keywords: string[];
  yearFrom: number | null;
  yearTo: number | null;
  /** Any of these rules. */
  rules: number[];
  /** Any of these results. */
  results: GameResultDto[];
  /** The page of games wanted. */
  offset: number;
  limit: number;
  /** The page of players wanted. */
  playerOffset: number;
  playerLimit: number;
}

/** A player or a tournament whose name holds what was typed. */
export interface DatabaseSuggestionDto {
  kind: "player" | "event";
  id: number;
  name: string;
  /** A player's country (its abbreviation), or a tournament's year. */
  detail: string;
  games: number;
}

export interface DatabaseNextMoveDto {
  point: PointDto;
  games: number;
  blackWins: number;
  whiteWins: number;
  draws: number;
}

export interface DatabaseGameRowDto {
  index: number;
  /** RenjuNet's id. */
  id: number;
  black: string;
  white: string;
  tournament: string;
  round: string;
  date: string;
  rule: string;
  result: GameResultDto;
  moves: number;
  /** With a position: the game's next move in it. */
  next: PointDto | null;
}

export interface DatabaseSearchDto {
  total: number;
  blackWins: number;
  whiteWins: number;
  draws: number;
  /** The page asked for, newest first. */
  games: DatabaseGameRowDto[];
  /** With a position: the moves played next, most played first. */
  nextMoves: DatabaseNextMoveDto[];
  /** With a position: the games found that end in it. */
  ended: number;
  /** The players of the games found. */
  playerTotal: number;
  /** The page asked for, the most games first. */
  players: DatabasePlayerStatsDto[];
}

/** A player's games among those a search found. */
export interface DatabasePlayerStatsDto {
  id: number;
  name: string;
  /** The country's abbreviation, or empty. */
  country: string;
  games: number;
  /** The games played with Black. */
  black: DatabaseScoreDto;
  /** The games played with White. */
  white: DatabaseScoreDto;
}

/** A player's results with one colour. The games whose result is unknown are
 * in `games` only. */
export interface DatabaseScoreDto {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

/** One game of the database, its moves ready for the board. */
export interface DatabaseGameDto {
  /** Its row, with `next` in the game's own orientation. */
  row: DatabaseGameRowDto;
  label: string;
  /** In the game's own orientation as recorded; up to the first illegal
   * move, if any. */
  moves: PointDto[];
  /** The ply of the position asked with, if the game reaches it in any
   * orientation, else the end. */
  ply: number;
  /** The first illegal move's number, when the moves stop before it. */
  illegalAt: number | null;
  opening: string;
  alt: string;
  swap: string;
  blackTime: number | null;
  whiteTime: number | null;
  info: string;
}
