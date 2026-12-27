import { describe, expect, it } from "vitest";
import type { PointDto, RootMoveDto } from "@/engine/types";
import { onlyMove, type AnalysisState } from "./analyses";
import { computeOverlayContent } from "./board-marks";

const I8: PointDto = { x: 8, y: 7 };
const I12: PointDto = { x: 8, y: 11 };

/** An analysis whose root has these candidates. */
const analysis = (
  candidates: PointDto[],
  rest: Partial<AnalysisState> = {},
): AnalysisState => ({
  movesKey: "",
  turn: "white",
  fourBlock: null,
  engine: "quintet-ai",
  multipv: false,
  root: {
    analysis: {
      mate: { status: "none" },
      mateKind: null,
      threat: { status: "none" },
      threatKind: null,
      defences: [],
      candidates: candidates.map((point) => ({ point, score: 0 })),
      nodes: 1,
    },
    elapsedMs: 0,
  },
  rootMoves: [],
  iterations: [],
  done: null,
  ...rest,
});

const rootMove: RootMoveDto = {
  point: I8,
  depth: 1,
  value: 10,
  winRate: 0.51,
  upperBound: false,
  nodes: 1,
  split: { tree: 1, quiescence: 0, mate: 0, leaves: 0 },
};

describe("onlyMove", () => {
  it("is the only candidate", () => {
    expect(onlyMove(analysis([I8]))).toEqual(I8);
    expect(onlyMove(analysis([I8, I12]))).toBeNull();
    expect(onlyMove(analysis([]))).toBeNull();
    expect(onlyMove(undefined)).toBeNull();
  });

  it("is not a candidate the search gave a value", () => {
    expect(onlyMove(analysis([I8], { rootMoves: [rootMove] }))).toBeNull();
  });

  it("is the block of a four, whatever the engine tells", () => {
    expect(onlyMove(analysis([], { root: null, fourBlock: I12 }))).toEqual(I12);
  });

  it("is marked on the board by the eval overlay", () => {
    const { marks } = computeOverlayContent(
      "eval",
      analysis([I8]),
      undefined,
      "white",
    );
    expect(marks).toMatchObject([{ point: I8, text: "", size: 1, dot: false }]);
  });
});

describe("the policy overlay", () => {
  const marksOf = (policies: (number | undefined)[]) => {
    const a = analysis([I8, I12]);
    a.root!.analysis.candidates.forEach((c, i) => (c.policy = policies[i]));
    return computeOverlayContent("candidates", a, undefined, "white").marks;
  };

  it("marks the candidates' ranks and probabilities", () => {
    expect(marksOf([0.996, 0.004])).toMatchObject([
      { point: I8, text: "1", sub: "100%" },
      { point: I12, text: "2", sub: "<1%" },
    ]);
  });

  it("marks the ranks alone when the engine sends no probability", () => {
    expect(marksOf([undefined, undefined])).toMatchObject([
      { text: "1", sub: "" },
      { text: "2", sub: "" },
    ]);
  });
});
