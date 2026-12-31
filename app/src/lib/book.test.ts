import { readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import type { PointDto } from "@/engine/types";
import { type BookPosition, Playbook, type PlaybookFile } from "./book";
import { pointToNotation } from "./points";

const FILES = ["D4-kagetsu", "I7-hogetsu", "D13-yusei", "I13-suisei"];
const book = new Playbook(
  FILES.map((name) => {
    const url = new URL(`../playbooks/${name}.json`, import.meta.url);
    return JSON.parse(readFileSync(url, "utf8"));
  }),
);

/** Kagetsu with some positions: `blacks/whites move longest size`, and an
 * estimate that the last ones may have. */
function kagetsu(
  lines: string[],
  estimates: PlaybookFile["positions"][number]["estimate"][] = [],
): PlaybookFile {
  return {
    version: 1,
    opening: {
      id: "D4",
      name: { ja: "花月", en: "Kagetsu" },
      moves: ["H8", "H9", "I9"],
    },
    winner: "black",
    positions: lines.map((line, i) => {
      const [stones, move, longest, size] = line.split(" ");
      const [black, white] = stones.split("/").map((side) => side.split(","));
      return {
        black,
        white,
        move,
        longest: Number(longest),
        size: Number(size),
        estimate: estimates[i],
      };
    }),
  };
}

function points(s: string): PointDto[] {
  return s.split(" ").map((m) => ({
    x: m.charCodeAt(0) - 65,
    y: Number(m.slice(1)) - 1,
  }));
}

function notations(found: BookPosition | null): string[] {
  if (found?.kind !== "start" && found?.kind !== "replies") return [];
  return found.moves.map((m) => pointToNotation(m.point));
}

describe("the book that comes with the app", () => {
  it("leads from the empty board to its four openings", () => {
    expect(notations(book.position([]))).toEqual(["H8"]);
    expect(notations(book.position(points("H8"))).sort()).toEqual(["H9", "I9"]);
    const names = ["H8 H9", "H8 I9"].flatMap((line) => {
      const found = book.position(points(line));
      if (found?.kind !== "start") throw new Error("no third moves");
      return found.moves.map((m) => m.opening?.name);
    });
    expect(names.sort()).toEqual(["Hogetsu", "Kagetsu", "Suisei", "Yusei"]);
  });

  it.each(FILES)("wins %s against every listed reply", (file) => {
    const opening = book.openings[FILES.indexOf(file)];
    const line = {
      D4: "H8 H9 I9",
      I7: "H8 I9 I7",
      D13: "H8 H9 J6",
      I13: "H8 I9 F6",
    }[opening.id]!;
    // Down the hardest replies, to a position whose replies all lose to a mate.
    const moves = points(line);
    let longest = Infinity;
    for (;;) {
      const found = book.position(moves);
      if (found?.kind === "win") {
        expect(found.move.longest).toBeLessThan(longest);
        longest = found.move.longest;
        moves.push(found.move.point);
      } else if (found?.kind === "replies") {
        if (found.moves.length === 0) break;
        moves.push(found.moves[0].point);
      } else {
        throw new Error(`the line ends at ${moves.map(pointToNotation)}`);
      }
      expect(book.position(moves)).toMatchObject({ opening });
    }
    expect(moves.length).toBeGreaterThan(8);
  });

  it("leaves out the easy replies far from the stones", () => {
    const yusei = book.position(points("H8 H9 J6 G8"));
    if (yusei?.kind !== "replies") throw new Error("no replies");
    // Of two replies that the symmetry of this position makes the same, one.
    expect([yusei.moves.length, yusei.far]).toEqual([45, 72]);
    expect(notations(yusei)).not.toContain("M12");
    // It has its answer all the same.
    expect(book.position(points("H8 H9 J6 G8 M12"))?.kind).toBe("win");
  });

  it("has nothing off the openings", () => {
    expect(book.position(points("G8"))).toBeNull();
    expect(book.position(points("H8 A1"))).toBeNull();
    expect(book.position(points("H8 H9 H10"))).toBeNull();
  });
});

describe("a small book", () => {
  // Black answers the fourth move G7 with J10, and then G8 with G9.
  const small = new Playbook([
    kagetsu(["H8,I9/G7,H9 J10 9 2", "H8,I9,J10/G7,G8,H9 G9 5 1"]),
  ]);
  const point = (s: string) => points(s)[0];

  it("lists the replies that need an answer", () => {
    expect(small.position(points("H8 H9 I9"))).toMatchObject({
      kind: "replies",
      moves: [{ point: point("G7"), longest: 10, positions: 2 }],
    });
    expect(small.position(points("H8 H9 I9 G7 J10 G8 G9"))).toMatchObject({
      kind: "replies",
      moves: [],
      far: 0,
    });
  });

  it("counts a far reply without listing it", () => {
    const far = new Playbook([
      kagetsu([
        "H8,I9/H9,M9 J10 9 10",
        "H8,I9/H9,M8 J10 9 11",
        "H8,I9/H9,L8 J10 9 1",
      ]),
    ]);
    expect(far.position(points("H8 H9 I9"))).toMatchObject({
      moves: [{ point: point("M8") }, { point: point("L8") }],
      far: 1,
    });
  });

  it("leaves out the replies that only delay the loss", () => {
    const line = "H8 H9 I9 G7 J10";
    const file = kagetsu([
      "H8,I9/G7,H9 J10 9 2",
      "H8,I9,J10/G7,G8,H9 G9 5 1",
      "H8,I9,J10/G7,F7,H9 E7 9 1",
    ]);
    file.positions[0].delays = ["F7"];
    const delayed = new Playbook([file]);
    expect(delayed.position(points(line))).toMatchObject({
      moves: [{ point: point("G8") }],
      delays: 1,
      longest: 6,
    });
    // Played all the same, it has its answer.
    expect(delayed.position(points(`${line} F7`))).toMatchObject({
      kind: "win",
      move: { point: point("E7") },
    });
    // With no other reply, the line is at its end.
    file.positions[0].delays = ["F7", "G8"];
    const ended = new Playbook([file]).position(points(line));
    expect(ended).toMatchObject({ moves: [], delays: 2, hardest: null });
    expect(new Playbook([file]).position(points(`${line} A1`))).toMatchObject({
      kind: "mate",
      ended: true,
    });
  });

  it("gives the winner's move, or says that there is a mate", () => {
    expect(small.position(points("H8 H9 I9 G7"))).toMatchObject({
      kind: "win",
      move: { point: point("J10"), longest: 9 },
    });
    expect(small.position(points("H8 H9 I9 A1"))).toMatchObject({
      kind: "mate",
      ended: false,
    });
    const end = "H8 H9 I9 G7 J10 G8 G9";
    expect(small.position(points(`${end} A1`))).toMatchObject({
      kind: "mate",
      ended: true,
    });
    expect(small.position(points(`${end} A1 A2`))).toBeNull();
    expect(small.position(points("H8 H9 I9 G7 A1"))).toBeNull();
  });

  it("ranks the replies by their difficulty, and tells the other moves", () => {
    const others = [
      { move: "H10", verdict: "good" },
      { move: "I8", verdict: "none" },
    ];
    const measured = new Playbook([
      kagetsu(
        ["H8,I9/G7,H9 J10 9 2", "H8,I9/G8,H9 J10 9 1"],
        [
          { difficulty: 0.5, miss: 30, others },
          { difficulty: 1.5, miss: 0, others: [] },
        ],
      ),
    ]);
    expect(notations(measured.position(points("H8 H9 I9")))).toEqual([
      "G8",
      "G7",
    ]);
    // Mirrored left to right.
    expect(measured.position(points("H8 H9 G9 I7"))).toMatchObject({
      move: { difficulty: 0.5 },
      choice: {
        miss: 30,
        others: [
          { point: point("H10"), verdict: "good" },
          { point: point("G8"), verdict: "none" },
        ],
      },
    });
  });

  it("tells the hardest reply, and the end of a line", () => {
    expect(small.position(points("H8 H9 I9"))).toMatchObject({
      hardest: point("G7"),
    });
    const end = small.position(points("H8 H9 I9 G7 J10 G8 G9"));
    expect(end).toMatchObject({ kind: "replies", hardest: null });
  });

  it("finds the last position in the book", () => {
    const ply = (s: string) => small.lastPly(points(s));
    expect(small.lastPly([])).toBe(0);
    expect(ply("G8")).toBe(0);
    expect(ply("H8 A1")).toBe(1);
    expect(ply("H8 H9 I9 G7 J10")).toBe(5);
    // A reply that loses to a mate, and what follows it.
    expect(ply("H8 H9 I9 A1")).toBe(3);
    expect(ply("H8 H9 I9 A1 A2")).toBe(3);
    // Another move than the winner's.
    expect(ply("H8 H9 I9 G7 A1 A2")).toBe(4);
    // Off the book and back in it, by another order.
    expect(ply("I9 G7 H8 H9 A1")).toBe(4);
  });

  it("finds a position in any move order and orientation", () => {
    expect(small.position(points("I9 G7 H8 H9"))?.kind).toBe("win");
    // Mirrored left to right.
    expect(small.position(points("H8 H9 G9 I7"))).toMatchObject({
      move: { point: point("F10") },
    });
  });
});

test("refuses a file of another version", () => {
  const file = kagetsu(["H8,I9/G7,H9 J10 9 1"]);
  expect(() => new Playbook([{ ...file, version: 2 }])).toThrow(
    "D4: not a playbook that this app reads",
  );
});
