/**
 * The opening book: what engines say of the positions of the 26 openings, up
 * to the fifth move. Its file (`src/book/openings.book`) has a line for each
 * source,
 *
 *     source<TAB>id<TAB>name<TAB>how it read the positions
 *
 * and one for each position and source: the moves to the position and, for
 * each move there, Black's chance after it in thousandths, or `B` or `W` for
 * a mate the source found for that side.
 *
 *     H8,H9,H10,E5<TAB>rapfi<TAB>G9=992 I9=B ...
 *
 * A position is looked up whatever the order of its moves and however the
 * board is turned or mirrored.
 */
import type { PointDto } from "@/engine/types";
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

/** The openings by their third move, in their usual order: direct (White's
 * second move at H9), then indirect (I9). */
const OPENINGS: { second: string; thirds: [string, string, string][] }[] = [
  {
    second: "H9",
    thirds: [
      ["H10", "寒星", "Kansei"],
      ["I10", "渓月", "Keigetsu"],
      ["J10", "疎星", "Sosei"],
      ["I9", "花月", "Kagetsu"],
      ["J9", "残月", "Zangetsu"],
      ["I8", "雨月", "Ugetsu"],
      ["J8", "金星", "Kinsei"],
      ["H7", "松月", "Shogetsu"],
      ["I7", "丘月", "Kyugetsu"],
      ["J7", "新月", "Shingetsu"],
      ["H6", "瑞星", "Zuisei"],
      ["I6", "山月", "Sangetsu"],
      ["J6", "遊星", "Yusei"],
    ],
  },
  {
    second: "I9",
    thirds: [
      ["J10", "長星", "Chosei"],
      ["J9", "峡月", "Kyogetsu"],
      ["J8", "恒星", "Kosei"],
      ["J7", "水月", "Suigetsu"],
      ["J6", "流星", "Ryusei"],
      ["I8", "雲月", "Ungetsu"],
      ["I7", "浦月", "Hogetsu"],
      ["I6", "嵐月", "Rangetsu"],
      ["H7", "銀月", "Gingetsu"],
      ["H6", "明星", "Myojo"],
      ["G7", "斜月", "Shagetsu"],
      ["G6", "名月", "Meigetsu"],
      ["F6", "彗星", "Suisei"],
    ],
  },
];

/** The fifth moves Black offers under Taraguchi-10. */
export const OFFERS = 10;

/** What a source says of a position: Black's chance, from 0 to 1, which is 1
 * or 0 when it found a mate. */
export interface BookValue {
  black: number;
  mate: boolean;
}

export interface BookSource {
  id: string;
  name: string;
  /** How it read the positions. */
  reading: string;
}

/** What a source says of a position with four stones. */
export interface FourthValue {
  /** After Black's best fifth move. */
  best: BookValue;
  /** After Black's tenth best: what offering ten leaves Black. `null` with
   * fewer fifth moves in the book. */
  tenth: BookValue | null;
}

export interface OpeningName {
  /** `D1` to `D13` and `I1` to `I13`. */
  id: string;
  japanese: string;
  name: string;
}

/** The moves of a position, by the move they are: each with what the
 * sources, in the book's order, say after it; `null` for one that says
 * nothing. */
export type BookMoves =
  | { kind: "first"; moves: { point: PointDto }[] }
  | {
      kind: "third";
      moves: {
        point: PointDto;
        opening: OpeningName;
        /** White's fourth moves after which ten offers leave Black a half at
         * most. */
        holds: (number | null)[];
      }[];
    }
  | {
      kind: "fourth";
      moves: { point: PointDto; values: (FourthValue | null)[] }[];
    }
  | {
      kind: "fifth";
      moves: { point: PointDto; values: (BookValue | null)[] }[];
    };

function parsePoint(s: string): PointDto {
  const x = s.charCodeAt(0) - 65;
  const y = Number(s.slice(1)) - 1;
  if (!(x >= 0 && x <= LAST && y >= 0 && y <= LAST)) {
    throw new Error(`"${s}" is not a point`);
  }
  return { x, y };
}

/** The name of the position after `moves`, whatever their order and the
 * board's orientation. */
function positionKey(moves: PointDto[]): string {
  let least: string | null = null;
  for (const turn of SYMMETRIES) {
    const sides: number[][] = [[], []];
    moves.forEach((m, i) => {
      const [x, y] = turn(m.x, m.y);
      sides[i % 2].push(x * (LAST + 1) + y);
    });
    const key = sides
      .map((s) => s.sort((a, b) => a - b).join(","))
      .join("/");
    if (least === null || key < least) least = key;
  }
  return least!;
}

function parseValue(s: string): BookValue {
  if (s === "B") return { black: 1, mate: true };
  if (s === "W") return { black: 0, mate: true };
  const n = Number(s);
  if (s === "" || !(n >= 0 && n <= 1000)) {
    throw new Error(`"${s}" is not a value`);
  }
  return { black: n / 1000, mate: false };
}

/** The better for Black first; a mate before a chance as high. */
function byBlack(a: BookValue, b: BookValue): number {
  const rank = (v: BookValue) => (v.mate ? (v.black === 1 ? 2 : -1) : v.black);
  return rank(b) - rank(a);
}

/** The mean of the chances given; `null` for none. */
export function meanBlack(values: (BookValue | null | undefined)[]) {
  const known = values.filter((v) => v != null);
  if (known.length === 0) return null;
  return known.reduce((sum, v) => sum + v.black, 0) / known.length;
}

/** `items` by `of`, the least first, those without at the end. */
function sortedBy<T>(items: T[], of: (item: T) => number | null): T[] {
  return items
    .map((item) => ({ item, by: of(item) ?? Infinity }))
    .sort((a, b) => (a.by === b.by ? 0 : a.by - b.by))
    .map(({ item }) => item);
}

export class OpeningBook {
  readonly sources: BookSource[] = [];
  /** By position with five stones, each source's value. */
  private fifths = new Map<string, (BookValue | null)[]>();
  /** By position with four stones, what follows from its fifth moves. */
  private fourths = new Map<string, (FourthValue | null)[]>();
  /** By position with three stones. */
  private openings = new Map<string, OpeningName>();

  constructor(text: string) {
    OPENINGS.forEach(({ second, thirds }, i) => {
      thirds.forEach(([third, japanese, name], j) => {
        const moves = ["H8", second, third].map(parsePoint);
        const id = `${"DI"[i]}${j + 1}`;
        this.openings.set(positionKey(moves), { id, japanese, name });
      });
    });
    text.split("\n").forEach((line, i) => {
      if (line === "" || line.startsWith("#")) return;
      try {
        this.readLine(line.split("\t"));
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        throw new Error(`line ${i + 1} of the opening book: ${why}`);
      }
    });
  }

  private readLine(cells: string[]) {
    if (cells[0] === "source" && cells.length === 4) {
      this.sources.push({ id: cells[1], name: cells[2], reading: cells[3] });
      return;
    }
    const source = this.sources.findIndex((s) => s.id === cells[1]);
    if (source < 0 || cells.length !== 3) throw new Error("not a position");
    const moves = cells[0].split(",").map(parsePoint);
    const values = cells[2].split(" ").map((entry) => {
      const [move, value] = entry.split("=");
      const v = parseValue(value ?? "");
      const key = positionKey([...moves, parsePoint(move)]);
      this.entry(this.fifths, key)[source] = v;
      return v;
    });
    values.sort(byBlack);
    this.entry(this.fourths, positionKey(moves))[source] = {
      best: values[0],
      tenth: values[OFFERS - 1] ?? null,
    };
  }

  private entry<T>(map: Map<string, (T | null)[]>, key: string) {
    let values = map.get(key);
    if (!values) {
      values = this.sources.map(() => null);
      map.set(key, values);
    }
    return values;
  }

  /** The opening the first three of `moves` make. */
  opening(moves: PointDto[]): OpeningName | null {
    if (moves.length < 3) return null;
    return this.openings.get(positionKey(moves.slice(0, 3))) ?? null;
  }

  /** What the sources say of the position after `moves`, five of them. */
  position(moves: PointDto[]): (BookValue | null)[] | null {
    if (moves.length !== 5) return null;
    return this.fifths.get(positionKey(moves)) ?? null;
  }

  /** The book's moves in the position after `moves`; `null` where it has
   * none. The fourth moves are sorted with the best for White first, the
   * fifth with the best for Black, by the sources' mean. */
  moves(moves: PointDto[]): BookMoves | null {
    switch (moves.length) {
      case 0:
        return { kind: "first", moves: [{ point: parsePoint("H8") }] };
      case 1: {
        if (pointToNotation(moves[0]) !== "H8") return null;
        const seconds = OPENINGS.map((o) => ({ point: parsePoint(o.second) }));
        return { kind: "first", moves: seconds };
      }
      case 2: {
        const thirds = this.next(moves, this.openings).map(
          ({ point, value }) => ({
            point,
            opening: value,
            holds: this.holds([...moves, point]),
          }),
        );
        if (thirds.length === 0) return null;
        const number = (id: string) => Number(id.slice(1));
        thirds.sort((a, b) => number(a.opening.id) - number(b.opening.id));
        return { kind: "third", moves: thirds };
      }
      case 3: {
        if (this.opening(moves) === null) return null;
        const fourths = this.next(moves, this.fourths).map(
          ({ point, value }) => ({ point, values: value }),
        );
        return {
          kind: "fourth",
          moves: sortedBy(fourths, (m) =>
            meanBlack(m.values.map((v) => v?.tenth)),
          ),
        };
      }
      case 4: {
        if (!this.fourths.has(positionKey(moves))) return null;
        const fifths = this.next(moves, this.fifths).map(
          ({ point, value }) => ({ point, values: value }),
        );
        return {
          kind: "fifth",
          moves: sortedBy(fifths, (m) => {
            const mean = meanBlack(m.values);
            return mean === null ? null : -mean;
          }),
        };
      }
      default:
        return null;
    }
  }

  /** For each source, the fourth moves of the opening `moves` after which
   * ten offers leave Black a half at most. */
  private holds(moves: PointDto[]): (number | null)[] {
    const fourths = this.next(moves, this.fourths);
    return this.sources.map((_, i) => {
      const tenths = fourths.flatMap(({ value }) => value[i]?.tenth ?? []);
      if (tenths.length === 0) return null;
      return tenths.filter((v) => v.black <= 0.5).length;
    });
  }

  /** The moves that lead from the position after `moves` to one in `known`,
   * one of those that symmetry makes the same: Black's lowest on the board,
   * White's highest, then the rightmost. */
  private next<T>(moves: PointDto[], known: Map<string, T>) {
    const black = moves.length % 2 === 0;
    const taken = new Set(moves.map(pointToNotation));
    const seen = new Set<string>();
    const found: { point: PointDto; value: T }[] = [];
    for (let row = 0; row <= LAST; row++) {
      for (let x = LAST; x >= 0; x--) {
        const point = { x, y: black ? row : LAST - row };
        if (taken.has(pointToNotation(point))) continue;
        const key = positionKey([...moves, point]);
        const value = known.get(key);
        if (value === undefined || seen.has(key)) continue;
        seen.add(key);
        found.push({ point, value });
      }
    }
    return found;
  }
}

/** A value for a table: a whole percentage, or who has the mate. */
export function formatBookValue(v: BookValue | null | undefined): string {
  if (v == null) return "–";
  if (v.mate) return v.black === 1 ? "B wins" : "W wins";
  return `${Math.round(100 * v.black)}%`;
}
