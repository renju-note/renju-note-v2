import { describe, expect, it } from "vitest";
import type { PointDto } from "@/engine/types";
import { pointToNotation } from "@/lib/points";
import {
  EMPTY_NOTEBOOK,
  parsePoint,
  withComment,
  withGame,
  type NotebookData,
  type NotebookGame,
} from "./notebook";
import {
  hasNotesFrom,
  lineThrough,
  nextMoves,
  treeRows,
  variationMarks,
  withGameAsVariation,
  withMainLine,
  withMovesBack,
  withPlayed,
  withVariation,
  withoutMoves,
} from "./variations";

const at = (s: string): PointDto[] => (s ? s.split(" ").map(parsePoint) : []);
const text = (moves: PointDto[]) => moves.map(pointToNotation).join(" ");

/** A notebook of these lines, the game's first. */
const tree = (main: string, ...variations: string[]): NotebookData => ({
  ...EMPTY_NOTEBOOK,
  moves: at(main).map(pointToNotation),
  variations: variations.map((v) => at(v).map(pointToNotation)),
});

const lines = (d: NotebookData) =>
  [d.moves, ...d.variations].map((line) => line.join(" "));

/** The list, a row a string: its depth in dots, and a folded one's length. */
const rows = (d: NotebookData, line: string) =>
  treeRows(d, at(line)).map(
    (r) =>
      ".".repeat(r.depth) +
      (r.moves.length ? pointToNotation(r.moves[r.moves.length - 1]) : "-") +
      (r.folded ? `+${r.folded.length}${r.folded.commented ? "c" : ""}` : ""),
  );

describe("a move played", () => {
  it("makes the game longer at its end", () => {
    const d = withPlayed(withPlayed(EMPTY_NOTEBOOK, at("H8")), at("H8 H9"));
    expect(lines(d)).toEqual(["H8 H9"]);
  });

  it("starts a variation elsewhere, which then gets longer", () => {
    let d = tree("H8 H9 J9");
    d = withPlayed(d, at("H8 I9"));
    d = withPlayed(d, at("H8 I9 J8"));
    expect(lines(d)).toEqual(["H8 H9 J9", "H8 I9 J8"]);
  });

  it("changes nothing when the tree has it", () => {
    const d = tree("H8 H9 J9", "H8 I9 J8");
    expect(withPlayed(d, at("H8 H9"))).toBe(d);
    expect(withPlayed(d, at("H8 I9"))).toBe(d);
  });

  it("is a variation after the end of a game with a source", () => {
    const d = withGame(tree("H8 H9"), { source: { kind: "renjunet" } });
    const played = withPlayed(withPlayed(d, at("H8 H9 J9")), at("H8 H9 J9 A1"));
    expect(lines(played)).toEqual(["H8 H9", "H8 H9 J9 A1"]);
  });
});

it("finds the line and the next moves of a position", () => {
  const d = tree("H8 H9 J9", "H8 I9 J8", "H8 I9 K8", "H8 H9 J9 A1");
  expect(text(lineThrough(d, at("H8")))).toBe("H8 H9 J9");
  expect(text(lineThrough(d, at("H8"), at("H8 I9 K8")))).toBe("H8 I9 K8");
  expect(text(lineThrough(d, at("H8 I9"), at("H8 H9 J9")))).toBe("H8 I9 J8");
  expect(text(nextMoves(d, at("H8")))).toBe("H9 I9");
  expect(text(nextMoves(d, at("H8 H9 J9")))).toBe("A1");
});

it("adds a variation, never to the game's moves", () => {
  const d = withVariation(tree("H8 H9", "H8 I9"), at("H8 H9 J9"));
  expect(lines(d)).toEqual(["H8 H9", "H8 I9", "H8 H9 J9"]);
  expect(withVariation(d, at("H8 H9 J9"))).toBe(d);
  expect(lines(withVariation(d, at("H8 I9 J8")))).toEqual([
    "H8 H9",
    "H8 H9 J9",
    "H8 I9 J8",
  ]);
});

describe("a game added as a variation", () => {
  const game: NotebookGame = {
    black: { name: "B" },
    white: { name: "W" },
    date: "2020-01-02",
    tournament: "T",
    round: "3",
    result: "draw",
    rule: "R",
  };
  const add = (d: NotebookData, moves: string, info = game) => {
    const r = withGameAsVariation(d, at(moves), info);
    return { ...r, at: text(r.at), lines: lines(r.data) };
  };

  it("leaves the tree at its first other move, commented there", () => {
    const d = withGame(tree("H8 H9 J9 J8", "H8 I9"), { note: "mine" });
    const r = add(d, "H8 H9 J9 G7 G8");
    expect(r.added).toBe(true);
    expect(r.at).toBe("H8 H9 J9 G7");
    expect(r.lines).toEqual(["H8 H9 J9 J8", "H8 I9", "H8 H9 J9 G7 G8"]);
    expect(r.data.rest).toBe(d.rest);
    expect(Object.values(r.data.positions)).toEqual([
      {
        moves: ["H8", "H9", "J9", "G7"],
        comment:
          "Black: B\nWhite: W\nDate: 2020-01-02\nTournament: T\nRound: 3\nResult: ½–½",
      },
    ]);
  });

  it("is turned to the tree's orientation", () => {
    // Every move turned by a quarter.
    const r = add(tree("H8 H9 J10 J9"), "H8 I8 J6 G8 G7");
    expect(r.at).toBe("H8 H9 J10 H7");
    expect(r.lines[1]).toBe("H8 H9 J10 H7 I7");
  });

  it("goes on from the last position in common, met in another order", () => {
    // Its second to fourth positions are not the tree's; its fifth is.
    const r = add(tree("H8 H9 J10 I9 K11 A1"), "K11 I9 J10 H9 H8 A2 A3");
    expect(r.lines[1]).toBe("H8 H9 J10 I9 K11 A2 A3");
    expect(r.at).toBe("H8 H9 J10 I9 K11 A2");
  });

  it("goes on from a variation, longer in its place", () => {
    const d = tree("H8 H9", "H8 I9 J8", "H8 G7");
    expect(add(d, "H8 I9 J8 A1").lines).toEqual([
      "H8 H9",
      "H8 I9 J8 A1",
      "H8 G7",
    ]);
  });

  it("never makes the game's moves longer", () => {
    expect(add(tree("H8 H9"), "H8 H9 J9").lines).toEqual(["H8 H9", "H8 H9 J9"]);
    expect(add(EMPTY_NOTEBOOK, "H8 H9").lines).toEqual(["", "H8 H9"]);
  });

  it("changes nothing when the tree has it all", () => {
    const d = tree("H8 H9 J9");
    const r = add(d, "H8 G8");
    expect(r.data).toBe(d);
    expect(r).toMatchObject({ added: false, at: "H8 H9" });
  });

  it("leaves out of the comment what is not known", () => {
    const r = add(EMPTY_NOTEBOOK, "H8", {
      white: { name: "W" },
      result: "unknown",
    });
    expect(r.data.positions["H8"].comment).toBe("White: W");
  });
});

it("makes a variation the main line, the old one a variation", () => {
  const d = tree("H8 H9 J9", "H8 G7", "H8 I9 J8");
  expect(lines(withMainLine(d, at("H8 I9 J8")))).toEqual([
    "H8 I9 J8",
    "H8 H9 J9",
    "H8 G7",
  ]);
  const longer = tree("H8 H9", "H8 H9 J9");
  expect(lines(withMainLine(longer, at("H8 H9 J9")))).toEqual(["H8 H9 J9"]);
});

describe("deleting", () => {
  let d = tree("H8 H9 J9", "H8 I9 J8", "H8 I9 K8", "H8 H9 A1");
  d = withComment(d, at("H8 I9 K8"), "x");
  d = withComment(d, at("H8"), "y");

  it("takes every line from the move, and its notes", () => {
    expect(hasNotesFrom(d, at("H8 I9"))).toBe(true);
    expect(hasNotesFrom(d, at("H8 H9"))).toBe(false);
    const cut = withoutMoves(d, at("H8 I9"));
    expect(lines(cut)).toEqual(["H8 H9 J9", "H8 H9 A1"]);
    expect(Object.keys(cut.positions)).toEqual(["H8"]);
    expect(lines(withoutMoves(d, at("H8 I9 J8")))).toEqual([
      "H8 H9 J9",
      "H8 I9 K8",
      "H8 H9 A1",
    ]);
  });

  it("ends the game before the move when it is the game's", () => {
    expect(lines(withoutMoves(d, at("H8 H9")))).toEqual([
      "H8",
      "H8 I9 J8",
      "H8 I9 K8",
    ]);
    expect(lines(withoutMoves(d, at("H8")))).toEqual([""]);
  });

  it("is taken back, what was changed since staying", () => {
    let cut = withoutMoves(d, at("H8 I9"));
    cut = withPlayed(cut, at("H8 B2"));
    const back = withMovesBack(cut, d, at("H8 I9"));
    expect(lines(back)).toEqual([
      "H8 H9 J9",
      "H8 H9 A1",
      "H8 B2",
      "H8 I9 J8",
      "H8 I9 K8",
    ]);
    expect(back.positions["H8,I9,K8"].comment).toBe("x");
  });

  it("gives the game its moves back", () => {
    const cut = withoutMoves(d, at("H8 H9"));
    expect(withMovesBack(cut, d, at("H8 H9")).moves).toEqual(d.moves);
    // The game has gone on another way: the old moves are a variation.
    const other = withMovesBack(withPlayed(cut, at("H8 B2")), d, at("H8 H9"));
    expect(lines(other)).toContain("H8 H9 J9");
    expect(lines(other)[0]).toBe("H8 B2");
  });
});

describe("the list", () => {
  const d = withComment(
    tree("H8 H9 J9", "H8 I9 J8", "H8 I9 K8 A1", "H8 H9 J9 B1"),
    at("H8 I9 K8 A1"),
    "x",
  );

  it("folds the variations the board is not on", () => {
    expect(rows(d, "H8 H9 J9")).toEqual([
      "-",
      "H8",
      "H9",
      ".I9+2c",
      "J9",
      ".B1+1",
    ]);
  });

  it("opens those it is on", () => {
    expect(rows(d, "H8 I9 K8 A1")).toEqual([
      "-",
      "H8",
      "H9",
      ".I9",
      ".J8",
      "..K8",
      "..A1",
      "J9",
      ".B1+1",
    ]);
  });

  it("starts at a variation when the board is deeper", () => {
    const deep = tree("A1 A2", "B1 B2 B3", "B1 C2 C3", "B1 C2 D3 D4");
    expect(rows(deep, "B1 C2 D3 D4")).toEqual([
      "B1",
      "B2",
      ".C2",
      ".C3",
      "..D3",
      "..D4",
      "B3",
    ]);
  });
});

it("marks the next moves unless there is only the board's own", () => {
  const d = tree("H8 H9", "H8 I9", "H8 H9 J9");
  const marks = (moves: string, line: string) =>
    variationMarks(d, at(moves), at(line)).map(
      (m) => `${m.text}${pointToNotation(m.point)}`,
    );
  expect(marks("H8", "H8 H9")).toEqual(["AH9", "BI9"]);
  expect(marks("", "H8 H9")).toEqual([]);
  expect(marks("H8 H9", "H8 H9")).toEqual(["AJ9"]);
});
