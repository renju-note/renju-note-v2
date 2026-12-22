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
