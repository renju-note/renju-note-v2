import { readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import type { PointDto } from "@/engine/types";
import { formatBookValue, OpeningBook } from "./book";
import { pointToNotation } from "./points";

const book = new OpeningBook(
  readFileSync(new URL("../book/openings.book", import.meta.url), "utf8"),
);

function points(s: string): PointDto[] {
  return s.split(" ").map((m) => ({
    x: m.charCodeAt(0) - 65,
    y: Number(m.slice(1)) - 1,
  }));
}

/** The moves of a small book with one source, by notation. */
function small(fifths: string): OpeningBook {
  return new OpeningBook(`source\ta\tA\ttest\nH8,H9,I9,G7\ta\t${fifths}\n`);
}

describe("the book that comes with the app", () => {
  it("names the 26 openings, 13 after each second move", () => {
    for (const [second, first, name] of [
      ["H9", "H10", "Kansei"],
      ["I9", "J10", "Chosei"],
    ]) {
      const found = book.moves(points(`H8 ${second}`));
      if (found?.kind !== "third") throw new Error("no third moves");
      expect(found.moves).toHaveLength(13);
      expect(pointToNotation(found.moves[0].point)).toBe(first);
      expect(found.moves[0].opening.name).toBe(name);
    }
  });

  it("has every fourth move in the central 7x7, valued by every source", () => {
    const positions = new Set<string>();
    for (const second of ["H9", "I9"]) {
      const thirds = book.moves(points(`H8 ${second}`));
      if (thirds?.kind !== "third") throw new Error("no third moves");
      for (const third of thirds.moves) {
        const line = [...points(`H8 ${second}`), third.point];
        const fourths = book.moves(line);
        if (fourths?.kind !== "fourth") throw new Error("no fourth moves");
        // 46 empty points, about half of them where the opening is symmetric.
        expect(fourths.moves.length).toBeGreaterThanOrEqual(23);
        for (const { point, values } of fourths.moves) {
          positions.add(pointToNotation(point) + third.opening.id);
          expect(values.every((v) => v?.tenth)).toBe(true);
        }
      }
    }
    expect(positions.size).toBeGreaterThan(998);
  });

  it("finds a position in any move order and orientation", () => {
    const line = book.moves(points("H8 H9 I9 J10"));
    const swapped = book.moves(points("I9 J10 H8 H9"));
    expect(line?.moves.length).toBeGreaterThan(0);
    expect(swapped).toEqual(line);
    // Mirrored left to right: the same values at the mirrored points.
    const mirrored = book.moves(points("H8 H9 G9 F10"));
    if (line?.kind !== "fifth" || mirrored?.kind !== "fifth") {
      throw new Error("no fifth moves");
    }
    const byPoint = (moves: typeof line.moves, mirror: boolean) =>
      Object.fromEntries(
        moves.map(({ point: { x, y }, values }) => [
          pointToNotation({ x: mirror ? 14 - x : x, y }),
          values,
        ]),
      );
    expect(byPoint(mirrored.moves, true)).toEqual(byPoint(line.moves, false));
    expect(book.opening(points("H8 H9 G9 F10"))?.name).toBe("Kagetsu");
  });

  it("knows the position after a fifth move, and nothing further", () => {
    const fifths = book.moves(points("H8 H9 I9 J10"));
    if (fifths?.kind !== "fifth") throw new Error("no fifth moves");
    const { point, values } = fifths.moves[0];
    const line = [...points("H8 H9 I9 J10"), point];
    expect(book.position(line)).toEqual(values);
    expect(book.moves(line)).toBeNull();
    expect(book.position([...line, ...points("A1")])).toBeNull();
  });

  it("has nothing off the openings", () => {
    expect(book.moves(points("G8"))).toBeNull();
    expect(book.moves(points("H8 A1"))).toBeNull();
    expect(book.moves(points("H8 H9 A1"))).toBeNull();
    expect(book.opening(points("H8 H9 A1"))).toBeNull();
  });
});

test("a fourth move is worth what the tenth best fifth leaves Black", () => {
  const ten = small("A1=100 B1=900 C1=B D1=800 E1=700 F1=600 G1=500 H1=400 I1=300 J1=W K1=200");
  const found = ten.moves(points("H8 H9 I9"));
  if (found?.kind !== "fourth") throw new Error("no fourth moves");
  expect(found.moves).toHaveLength(1);
  expect(found.moves[0].values).toEqual([
    { best: { black: 1, mate: true }, tenth: { black: 0.1, mate: false } },
  ]);
  const nine = small("A1=100 B1=900").moves(points("H8 H9 I9"));
  expect(nine).toMatchObject({ moves: [{ values: [{ tenth: null }] }] });
});

test("sorts fifth moves with the best for Black first", () => {
  const found = small("A1=100 B1=W C1=B D1=800").moves(points("H8 H9 I9 G7"));
  expect(found?.moves.map((m) => pointToNotation(m.point))).toEqual([
    "C1",
    "D1",
    "A1",
    "B1",
  ]);
});

test("tells the line of a mistake in the file", () => {
  expect(() => small("A1=1001")).toThrow('line 2 of the opening book: "1001"');
  expect(() => small("P1=1")).toThrow('"P1" is not a point');
  expect(() => new OpeningBook("H8,H9\tb\tA1=1")).toThrow("not a position");
});

test("formats a value", () => {
  expect(formatBookValue(null)).toBe("–");
  expect(formatBookValue({ black: 0.426, mate: false })).toBe("43%");
  expect(formatBookValue({ black: 1, mate: true })).toBe("B wins");
  expect(formatBookValue({ black: 0, mate: true })).toBe("W wins");
});
