import { describe, expect, it } from "vitest";
import {
  EMPTY_NOTEBOOK,
  parsePoint,
  withAnalysis,
  type NotebookAnalysis,
  type NotebookData,
} from "./notebook";
import {
  countGrades,
  mainEngine,
  pendingPositions,
  reviewGame,
  type ReviewPlan,
} from "./review";

const MOVES = ["H8", "H9", "I9", "G7", "J8", "I8", "I10", "J11", "G8"];
const ENGINE = { name: "X", version: "1" };

const GAME: NotebookData = { ...EMPTY_NOTEBOOK, moves: MOVES };

/** `data` with a result after `ply` moves, for the side to move. */
function known(
  data: NotebookData,
  ply: number,
  a: Partial<NotebookAnalysis>,
): NotebookData {
  return withAnalysis(data, MOVES.slice(0, ply).map(parsePoint), {
    engine: ENGINE,
    best: "O15",
    pv: ["O15"],
    nodes: 1,
    elapsedMs: 1000,
    depth: 1,
    ...a,
  });
}

describe("a move's review", () => {
  it("is what it cost its player", () => {
    // Black to move after 6: 60% before, White then having 75%.
    let data = known(GAME, 6, { winRate: 0.6 });
    data = known(data, 7, { winRate: 0.75 });
    // White's 8th gives Black 50%: 25% of White's 75 are gone.
    data = known(data, 8, { winRate: 0.5 });
    const positions = reviewGame(data, ENGINE, null);
    expect(positions[7].blackRate).toBeCloseTo(0.25);
    expect(positions[7].move).toMatchObject({
      player: "black",
      grade: "blunder",
      best: "O15",
      missedMate: null,
    });
    expect(positions[7].move?.loss).toBeCloseTo(0.35);
    expect(positions[8].move).toMatchObject({
      player: "white",
      grade: "mistake",
    });
    expect(countGrades(positions)).toEqual({
      black: { mistake: 0, blunder: 1 },
      white: { mistake: 1, blunder: 0 },
    });
    // Nothing is known around the 9th, nor before the 6th.
    expect(positions[9]).toEqual({ ply: 9, blackRate: null, move: null });
    expect(positions[6].move).toBeNull();
  });

  it("does not blame the engine's own move, nor an opening's", () => {
    let data = known(GAME, 6, { winRate: 0.9, best: "I10" });
    data = known(data, 7, { winRate: 0.9 });
    expect(reviewGame(data, ENGINE, null)[7].move).toMatchObject({
      loss: 0,
      grade: null,
    });
    data = known(GAME, 4, { winRate: 0.9 });
    data = known(data, 5, { winRate: 0.9 });
    expect(reviewGame(data, ENGINE, null)[5].move?.grade).toBeNull();
  });

  it("tells a mate that was missed, if the win went with it", () => {
    let data = known(GAME, 6, { winRate: 1, mateIn: 7 });
    data = known(data, 7, { winRate: 0.1 });
    expect(reviewGame(data, ENGINE, null)[7].move).toMatchObject({
      grade: "mistake",
      missedMate: 7,
    });
    data = known(data, 7, { winRate: 0.01, nodes: 2 });
    expect(reviewGame(data, ENGINE, null)[7].move?.grade).toBeNull();
    data = known(data, 7, { winRate: 0, mateIn: -9, nodes: 3 });
    expect(reviewGame(data, ENGINE, null)[7].move).toMatchObject({
      grade: null,
      missedMate: null,
    });
  });

  it("looks past only moves, which come without a value", () => {
    // White must play J11 after 7, and does.
    let data = known(GAME, 6, { winRate: 0.6 });
    data = known(data, 7, { best: "J11" });
    data = known(data, 8, { winRate: 0.2 });
    const forced = reviewGame(data, ENGINE, null);
    expect(forced[7].blackRate).toBeCloseTo(0.2);
    expect(forced[7].move?.loss).toBeCloseTo(0.4);
    expect(forced[8].move?.loss).toBe(0);
    // Had it been another move, White would have lost what it had.
    data = known(data, 7, { best: "A1", nodes: 2 });
    data = known(data, 8, { winRate: 1, mateIn: 1, nodes: 2 });
    const missed = reviewGame(data, ENGINE, null);
    expect(missed[7]).toMatchObject({ blackRate: null, move: null });
    expect(missed[8].move).toMatchObject({ player: "white", best: "A1" });
    expect(missed[8].move?.loss).toBeCloseTo(0.4);
  });

  it("knows the end of the game from the board", () => {
    const data = known(GAME, 8, { winRate: 0.7 });
    const won = reviewGame(data, ENGINE, { kind: "win", winner: "white" });
    expect(won[9]).toMatchObject({
      blackRate: 0,
      move: { player: "black", grade: "blunder" },
    });
  });
});

describe("the engine of a review", () => {
  it("is the one with the most positions, whose values alone count", () => {
    const other = { name: "Y", version: null };
    let data = known(GAME, 6, { winRate: 0.6 });
    data = known(data, 7, { winRate: 0.4 });
    data = known(data, 7, { winRate: 0.9, engine: other });
    expect(mainEngine(GAME)).toBeNull();
    expect(mainEngine(data)).toEqual(ENGINE);
    expect(reviewGame(data, ENGINE, null)[7].blackRate).toBeCloseTo(0.6);
    expect(reviewGame(data, other, null)[6].blackRate).toBeNull();
  });
});

describe("the positions to search", () => {
  const plan: ReviewPlan = { timeMs: 2000, engine: ENGINE, done: new Set() };
  const plies = (data: NotebookData, p: ReviewPlan, ended = false) =>
    pendingPositions(data, p, ended).map((m) => m.length);

  it("are all but the empty board and an ended one", () => {
    expect(plies(GAME, plan)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(plies(GAME, plan, true)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(plies(EMPTY_NOTEBOOK, plan)).toEqual([]);
  });

  it("leave out those searched, or known well enough", () => {
    let data = known(GAME, 1, { winRate: 0.5, elapsedMs: 1900 });
    data = known(data, 2, { winRate: 0.5, elapsedMs: 300 });
    data = known(data, 3, { winRate: 1, mateIn: 5, elapsedMs: 3 });
    data = known(data, 6, { elapsedMs: 3 });
    const done = new Set(["H8,H9,I9,G7"]);
    expect(plies(data, { ...plan, done })).toEqual([2, 5, 7, 8, 9]);
    // Before the engine has given its name, or with another.
    expect(plies(data, { ...plan, engine: null })).toHaveLength(9);
  });
});
