import { pointToNotation, type BoardMark, type PointDto } from "../engine/types";
import {
  parsePoint,
  turnAt,
  type NotebookData,
  type NotebookPoint,
  type NotebookPosition,
} from "./notebook";

/** The game's moves and its variations as a tree. The notebook holds it as
 * lines, each every move from the empty board: the game's moves first, then
 * the variations (`Notebook::variations` in `notebook.rs`). Every position
 * the board shows and every one with a note is on one of them. */

type Line = NotebookPoint[];

function startsWith(line: Line, start: Line): boolean {
  return (
    line.length >= start.length && start.every((p, i) => p === line[i])
  );
}

/** Whether `moves` begin with `start`. */
export function startsWithMoves(moves: PointDto[], start: PointDto[]): boolean {
  return startsWith(moves.map(pointToNotation), start.map(pointToNotation));
}

function linesOf(data: NotebookData): Line[] {
  return [data.moves, ...data.variations];
}

/** `lines` without those that are only the start of another or of `main`,
 * and without repeats. */
function wholeLines(main: Line, lines: Line[]): Line[] {
  const passed = new Set<string>();
  for (const line of [main, ...lines]) {
    for (let n = 0; n < line.length; n++) {
      passed.add(line.slice(0, n).join(","));
    }
  }
  const seen = new Set([main.join(",")]);
  return lines.filter((line) => {
    const key = line.join(",");
    if (passed.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Whether the tree has the position after `moves`. */
export function hasMoves(data: NotebookData, moves: PointDto[]): boolean {
  const at = moves.map(pointToNotation);
  return linesOf(data).some((line) => startsWith(line, at));
}

/** The line that goes through the position after `moves`: `preferred` if it
 * does, else the first. */
export function lineThrough(
  data: NotebookData,
  moves: PointDto[],
  preferred: PointDto[] = [],
): PointDto[] {
  const at = moves.map(pointToNotation);
  if (startsWith(preferred.map(pointToNotation), at)) return preferred;
  const line = linesOf(data).find((l) => startsWith(l, at));
  return line ? line.map(parsePoint) : moves;
}

/** The moves that follow the position after `moves`, in the tree's order. */
export function nextMoves(data: NotebookData, moves: PointDto[]): PointDto[] {
  const at = moves.map(pointToNotation);
  const next = linesOf(data)
    .filter((line) => line.length > at.length && startsWith(line, at))
    .map((line) => line[at.length]);
  return [...new Set(next)].map(parsePoint);
}

/** `data` with the last of `moves` played after the others. At the end of a
 * line it makes the line longer, elsewhere it starts a variation; after the
 * last move of a game taken from a source too, whose moves stay as they were
 * played. A move the tree has changes nothing. */
export function withPlayed(
  data: NotebookData,
  moves: PointDto[],
): NotebookData {
  if (moves.length === 0 || hasMoves(data, moves)) return data;
  const played = moves.map(pointToNotation);
  const endsBefore = (line: Line) =>
    line.length === played.length - 1 && startsWith(played, line);
  if (endsBefore(data.moves)) {
    const recorded =
      data.rest.game.source !== undefined && data.moves.length > 0;
    if (!recorded) return { ...data, moves: played };
  }
  const at = data.variations.findIndex(endsBefore);
  return {
    ...data,
    variations:
      at < 0
        ? [...data.variations, played]
        : data.variations.map((line, i) => (i === at ? played : line)),
  };
}

/** `data` with `line` as a variation, unless the tree has it. */
export function withVariation(
  data: NotebookData,
  line: PointDto[],
): NotebookData {
  if (hasMoves(data, line)) return data;
  const added = line.map(pointToNotation);
  return {
    ...data,
    variations: wholeLines(data.moves, [...data.variations, added]),
  };
}

/** `data` with `line` as the game's moves, and those it had as the first
 * variation. */
export function withMainLine(
  data: NotebookData,
  line: PointDto[],
): NotebookData {
  const main = line.map(pointToNotation);
  return {
    ...data,
    moves: main,
    variations: wholeLines(main, [data.moves, ...data.variations]),
  };
}

/** `data` without the last of `moves` in the position before it, nor what
 * follows it: the moves of every line and the notes. */
export function withoutMoves(
  data: NotebookData,
  moves: PointDto[],
): NotebookData {
  if (moves.length === 0) return data;
  const cut = moves.map(pointToNotation);
  const shorten = (line: Line) =>
    startsWith(line, cut) ? cut.slice(0, -1) : line;
  const main = shorten(data.moves);
  return {
    ...data,
    moves: main,
    variations: wholeLines(main, data.variations.map(shorten)),
    positions: Object.fromEntries(
      Object.entries(data.positions).filter(([, p]) => !startsWith(p.moves, cut)),
    ),
  };
}

/** `data`, some changes after `withoutMoves(before, moves)`, with what that
 * took away back. */
export function withMovesBack(
  data: NotebookData,
  before: NotebookData,
  moves: PointDto[],
): NotebookData {
  const cut = moves.map(pointToNotation);
  // The game's moves are longer again only if they still end where they
  // were cut.
  const main =
    startsWith(before.moves, cut) &&
    data.moves.join(",") === cut.slice(0, -1).join(",")
      ? before.moves
      : data.moves;
  const back = linesOf(before).filter((line) => startsWith(line, cut));
  const notes = Object.entries(before.positions).filter(([, p]) =>
    startsWith(p.moves, cut),
  );
  return {
    ...data,
    moves: main,
    variations: wholeLines(main, [...data.variations, ...back]),
    positions: { ...Object.fromEntries(notes), ...data.positions },
  };
}

function hasNotes(p: NotebookPosition): boolean {
  return Boolean(p.comment || p.analyses?.length || p.mates?.length);
}

/** Whether there are notes on the position after `moves` or on one that
 * follows it. */
export function hasNotesFrom(data: NotebookData, moves: PointDto[]): boolean {
  const at = moves.map(pointToNotation);
  return Object.values(data.positions).some(
    (p) => startsWith(p.moves, at) && hasNotes(p),
  );
}

/** The marks of the moves that follow the board's position, `A`, `B`, …:
 * none where the only one is the next on `line`, the board's. */
export function variationMarks(
  data: NotebookData,
  moves: PointDto[],
  line: PointDto[],
): BoardMark[] {
  const next = nextMoves(data, moves);
  if (next.length === 0) return [];
  if (next.length === 1 && line.length > moves.length) return [];
  return next.map((point, i) => ({
    point,
    player: turnAt(moves.length),
    text: i < 26 ? String.fromCharCode(65 + i) : "",
    sub: "",
    strength: null,
    size: 0.7,
    dot: i >= 26,
  }));
}

/** A position of the tree. */
interface Node {
  moves: Line;
  /** On the game's moves. */
  main: boolean;
  children: Node[];
}

function treeOf(data: NotebookData): Node {
  const root: Node = { moves: [], main: true, children: [] };
  linesOf(data).forEach((line, index) => {
    let node = root;
    line.forEach((p, i) => {
      let child = node.children.find((c) => c.moves[i] === p);
      if (!child) {
        child = {
          moves: line.slice(0, i + 1),
          main: index === 0,
          children: [],
        };
        node.children.push(child);
      }
      node = child;
    });
  });
  return root;
}

/** The next move of a node's own line: the others start variations. The
 * game's moves end where the game does. */
function follower(node: Node): Node | undefined {
  const first = node.children[0];
  return node.main && !first?.main ? undefined : first;
}

/** A line of the Notebook tab's list. */
export interface TreeRow {
  /** The moves that lead to the row's position. */
  moves: PointDto[];
  /** How many variations deep it is shown. */
  depth: number;
  main: boolean;
  /** For a variation shown as its first move only: how many moves its line
   * has, and whether there is a comment in it. */
  folded: { length: number; commented: boolean } | null;
}

/** How many variations deep the list goes: from a deeper line, it starts at
 * the variation this many above it. */
const MAX_DEPTH = 2;

/** The rows of the list with the board on `line`: the game's moves, each
 * variation under the move it is played instead of, open if `line` goes
 * through it and else folded. The first row is the start position, or the
 * first move of a variation when `line` is too deep to be shown from there. */
export function treeRows(data: NotebookData, line: PointDto[]): TreeRow[] {
  const root = treeOf(data);
  const onLine = new Set<Node>([root]);
  const starts: Node[] = [];
  let node = root;
  for (const p of line.map(pointToNotation)) {
    const child = node.children.find((c) => c.moves[c.moves.length - 1] === p);
    if (!child) break;
    if (child !== follower(node)) starts.push(child);
    onLine.add(child);
    node = child;
  }

  const comments = Object.values(data.positions).filter((p) => p.comment);
  const rows: TreeRow[] = [];
  const add = (n: Node, depth: number, folded: TreeRow["folded"] = null) =>
    rows.push({
      moves: n.moves.map(parsePoint),
      depth,
      main: n.main,
      folded,
    });
  const addFolded = (start: Node, depth: number) => {
    let end = start;
    for (let n: Node | undefined = start; n; n = follower(n)) end = n;
    add(start, depth, {
      length: end.moves.length - start.moves.length + 1,
      commented: comments.some((p) => startsWith(p.moves, start.moves)),
    });
  };
  const addLine = (start: Node, depth: number) => {
    add(start, depth);
    for (let n: Node | undefined = start; n; n = follower(n)) {
      const next = follower(n);
      if (next) add(next, depth);
      for (const child of n.children) {
        if (child === next) continue;
        if (onLine.has(child)) addLine(child, depth + 1);
        else addFolded(child, depth + 1);
      }
    }
  };
  addLine(starts.at(-1 - MAX_DEPTH) ?? root, 0);
  return rows;
}
