/**
 * The playbook: openings that one side wins, with the winner's move at each
 * position and the replies to it that need a move of their own. Its files
 * (`src/book/*.book`) start with the opening,
 *
 *     opening<TAB>id<TAB>name<TAB>romanised name<TAB>winner<TAB>its moves
 *
 * and have a line for each position with the winner to move: Black's and
 * White's stones, the winning move, how many stones the longest line adds from
 * there to its five or the four that cannot be stopped, and how many lines of
 * the file the win needs, this one included.
 *
 *     G7,H8/G9,H7<TAB>F6<TAB>35<TAB>97
 *
 * A line may go on with how hard the win is, from the values that Rapfi gives
 * the moves at a first look and after a longer one: the difficulty from there
 * to the win (how many even choices in a row the winner has to get right,
 * against the hardest replies), how often in percent a first look lets the win
 * slip at this move, and the other moves, the most tempting first: `+` for a
 * mate by Rapfi, `=` for a value that looks winning, `-` for a win let slip.
 *
 *     ...<TAB>4.2<TAB>35<TAB>I9=,G8-
 *
 * After a winner's move, the replies that need an answer are those that lead
 * to another line of the file. Every other reply loses to a mate by fours or
 * threats, which the files leave out.
 *
 * A position is looked up whatever the order of its moves and however the
 * board is turned or mirrored.
 */
import type { PlayerDto, PointDto } from "@/engine/types";
import { pointToNotation } from "@/lib/points";

const LAST = 14;

/** The board's symmetries. */
const SYMMETRIES: ((x: number, y: number) => [number, number])[] = [
  (x, y) => [x, y],
  (x, y) => [LAST - x, y],
  (x, y) => [x, LAST - y],
  (x, y) => [LAST - x, LAST - y],
  (x, y) => [y, x],
  (x, y) => [LAST - y, x],
  (x, y) => [y, LAST - x],
  (x, y) => [LAST - y, LAST - x],
];

export interface Opening {
  /** `D1` to `D13` and `I1` to `I13`. */
  id: string;
  japanese: string;
  name: string;
  winner: PlayerDto;
}

export interface BookMove {
  point: PointDto;
  /** How many moves the longest line has, this one included. */
  longest: number;
  /** How many positions with a move to know the winner may meet: the more,
   * the more there is to learn. */
  positions: number;
  /** How many even choices in a row the winner has to get right from here,
   * against the hardest replies; `null` where it is not measured. */
  difficulty: number | null;
}

/** What Rapfi says of a move other than the book's. */
export interface OtherMove {
  point: PointDto;
  /** It has a mate, looks winning, or has no win that Rapfi sees. */
  verdict: "mate" | "good" | "slip";
}

/** How hard it is to find a winning move. */
export interface Choice {
  /** How often a first look lets the win slip, in percent. */
  slip: number;
  /** The most tempting first. */
  others: OtherMove[];
}

/** How many replies are listed and marked on the board: right after the
 * opening nearly every move is one with an answer of its own. */
export const REPLIES_SHOWN = 24;

/** A reply this many lines or more from every stone is far: it does little,
 * and its answer is seldom needed. */
const FAR_DISTANCE = 4;
/** One that asks more positions than this of the winner is listed all the
 * same. */
const FAR_POSITIONS = 10;

/** What the book has of a position. */
export type BookPosition =
  /** On the way to the openings; one with three stones has its name. */
  | { kind: "start"; moves: { point: PointDto; opening: Opening | null }[] }
  /** The winner's move. */
  | { kind: "win"; opening: Opening; move: BookMove; choice: Choice | null }
  /** After the winner's move: the replies with an answer of their own, the
   * hardest first, and how many easy ones far from the stones are left out of
   * them. */
  | {
      kind: "replies";
      opening: Opening;
      moves: BookMove[];
      far: number;
      /** Of all the replies: the longest line, and the hardest. */
      longest: number;
      difficulty: number | null;
    }
  /** After any other reply: the winner has a mate by fours or threats. */
  | { kind: "mate"; opening: Opening };

/** Black's and White's stones. */
type Sides = [PointDto[], PointDto[]];

interface Win {
  opening: Opening;
  /** The position as the file has it, for the orientation of `best`. */
  sides: Sides;
  best: PointDto;
  longest: number;
  positions: number;
  difficulty: number | null;
  /** In the orientation of `sides`. */
  choice: Choice | null;
}

const VERDICTS: Record<string, OtherMove["verdict"]> = {
  "+": "mate",
  "=": "good",
  "-": "slip",
};

function parseOther(s: string): OtherMove {
  const verdict = VERDICTS[s.slice(-1)];
  if (!verdict) throw new Error(`"${s}" is not a move with a verdict`);
  return { point: parsePoint(s.slice(0, -1)), verdict };
}

function parsePoint(s: string): PointDto {
  const x = s.charCodeAt(0) - 65;
  const y = Number(s.slice(1)) - 1;
  if (!(x >= 0 && x <= LAST && y >= 0 && y <= LAST)) {
    throw new Error(`"${s}" is not a point`);
  }
  return { x, y };
}

function parsePoints(s: string): PointDto[] {
  return s === "" ? [] : s.split(",").map(parsePoint);
}

function sidesOf(moves: PointDto[]): Sides {
  return [
    moves.filter((_, i) => i % 2 === 0),
    moves.filter((_, i) => i % 2 === 1),
  ];
}

/** `sides` with one more stone, of the side to move. */
function withStone([black, white]: Sides, point: PointDto): Sides {
  return black.length === white.length
    ? [[...black, point], white]
    : [black, [...white, point]];
}

/** The position's name turned by one of the symmetries. */
function turnedKey(sides: Sides, turn: (typeof SYMMETRIES)[number]): string {
  return sides
    .map((stones) =>
      stones
        .map(({ x, y }) => {
          const [tx, ty] = turn(x, y);
          return tx * (LAST + 1) + ty;
        })
        .sort((a, b) => a - b)
        .join(","),
    )
    .join("/");
}

/** The position's name whatever the board's orientation. */
function positionKey(sides: Sides): string {
  return SYMMETRIES.map((turn) => turnedKey(sides, turn)).reduce((a, b) =>
    b < a ? b : a,
  );
}

export class Playbook {
  readonly openings: Opening[] = [];
  /** By position, on the way to the openings and at them. */
  private starts = new Map<string, Opening | null>();
  /** By position with the winner to move. */
  private wins = new Map<string, Win>();
  /** The positions with the loser to move: the winner has just played the
   * book's move, or the opening itself. */
  private lost = new Map<string, Opening>();

  constructor(files: string[]) {
    for (const file of files) {
      let opening: Opening | null = null;
      file.split("\n").forEach((line, i) => {
        if (line === "" || line.startsWith("#")) return;
        try {
          const cells = line.split("\t");
          if (cells[0] === "opening") opening = this.readOpening(cells);
          else if (opening !== null) this.readWin(opening, cells);
          else throw new Error("no opening before it");
        } catch (err) {
          const why = err instanceof Error ? err.message : String(err);
          throw new Error(`line ${i + 1} of the playbook: ${why}`);
        }
      });
    }
  }

  private readOpening(cells: string[]): Opening {
    const [, id, japanese, name, winner, line] = cells;
    if (cells.length !== 6 || (winner !== "black" && winner !== "white")) {
      throw new Error("not an opening");
    }
    const opening: Opening = { id, japanese, name, winner };
    const moves = parsePoints(line);
    for (let n = 1; n < moves.length; n++) {
      this.starts.set(positionKey(sidesOf(moves.slice(0, n))), null);
    }
    const key = positionKey(sidesOf(moves));
    this.starts.set(key, opening);
    const turn = moves.length % 2 === 0 ? "black" : "white";
    if (turn !== winner) this.lost.set(key, opening);
    this.openings.push(opening);
    return opening;
  }

  private readWin(opening: Opening, cells: string[]) {
    const [stones, move, plies, size, hard, slip, others] = cells;
    const [black, white] = stones.split("/").map(parsePoints);
    const longest = Number(plies);
    const positions = Number(size);
    const measured = cells.length === 7;
    const difficulty = measured ? Number(hard) : null;
    if (
      !(measured || cells.length === 4) ||
      !white ||
      !(longest > 0 && positions > 0) ||
      Number.isNaN(difficulty ?? 0)
    ) {
      throw new Error("not a position");
    }
    const choice = measured
      ? {
          slip: Number(slip),
          others: others === "" ? [] : others.split(",").map(parseOther),
        }
      : null;
    const sides: Sides = [black, white];
    const best = parsePoint(move);
    this.wins.set(positionKey(sides), {
      opening,
      sides,
      best,
      longest,
      positions,
      difficulty,
      choice,
    });
    this.lost.set(positionKey(withStone(sides, best)), opening);
  }

  /** What the book has of the position after `moves`; `null` for nothing. */
  position(moves: PointDto[]): BookPosition | null {
    const sides = sidesOf(moves);
    const key = positionKey(sides);
    // Two openings may lead to one position: it is the one these moves began.
    const begun = this.starts.get(positionKey(sidesOf(moves.slice(0, 3))));
    const win = this.wins.get(key);
    if (win) {
      const point = pointOn(sides, win, win.best);
      const { longest, positions, difficulty } = win;
      const choice = win.choice && {
        ...win.choice,
        others: win.choice.others.map((other) => ({
          ...other,
          point: pointOn(sides, win, other.point),
        })),
      };
      return {
        kind: "win",
        opening: begun ?? win.opening,
        move: { point, longest, positions, difficulty },
        choice,
      };
    }
    const lost = this.lost.get(key);
    if (lost) {
      const replies = nextIn(sides, this.wins).map(({ point, value }) => ({
        point,
        longest: value.longest + 1,
        positions: value.positions,
        difficulty: value.difficulty,
      }));
      replies.sort(
        (a, b) =>
          (b.difficulty ?? 0) - (a.difficulty ?? 0) ||
          b.positions - a.positions,
      );
      const moves = replies.filter((reply) => !isFar(sides, reply));
      const far = replies.length - moves.length;
      return {
        kind: "replies",
        opening: begun ?? lost,
        moves,
        far,
        longest: Math.max(0, ...replies.map((reply) => reply.longest)),
        difficulty: replies[0]?.difficulty ?? null,
      };
    }
    const before = this.lost.get(positionKey(sidesOf(moves.slice(0, -1))));
    if (moves.length > 0 && before) {
      return { kind: "mate", opening: begun ?? before };
    }
    if (moves.length > 0 && !this.starts.has(key)) return null;
    const starts = nextIn(sides, this.starts).map(({ point, value }) => ({
      point,
      opening: value,
    }));
    return starts.length > 0 ? { kind: "start", moves: starts } : null;
  }
}

/** Whether `reply` is an easy one away from the stones. */
function isFar(sides: Sides, { point, positions }: BookMove): boolean {
  const distances = sides
    .flat()
    .map(({ x, y }) => Math.max(Math.abs(point.x - x), Math.abs(point.y - y)));
  return (
    Math.min(...distances) >= FAR_DISTANCE && positions <= FAR_POSITIONS
  );
}

/** A move of the file on the board, which has the position in some
 * orientation. */
function pointOn(sides: Sides, win: Win, move: PointDto): PointDto {
  const key = positionKey(withStone(win.sides, move));
  const found = freePoints(sides).find(
    (point) => positionKey(withStone(sides, point)) === key,
  );
  if (!found) throw new Error("the book's move is not on the board");
  return found;
}

/** The moves that lead to a position in `known`, one of those that symmetry
 * makes the same. */
function nextIn<T>(sides: Sides, known: Map<string, T>) {
  const seen = new Set<string>();
  const found: { point: PointDto; value: T }[] = [];
  for (const point of freePoints(sides)) {
    const key = positionKey(withStone(sides, point));
    const value = known.get(key);
    if (value === undefined || seen.has(key)) continue;
    seen.add(key);
    found.push({ point, value });
  }
  return found;
}

/** From the top right, row by row: of moves that symmetry makes the same,
 * the one usually shown comes first. */
function freePoints(sides: Sides): PointDto[] {
  const taken = new Set(sides.flat().map(pointToNotation));
  const free: PointDto[] = [];
  for (let y = LAST; y >= 0; y--) {
    for (let x = LAST; x >= 0; x--) {
      if (!taken.has(pointToNotation({ x, y }))) free.push({ x, y });
    }
  }
  return free;
}
