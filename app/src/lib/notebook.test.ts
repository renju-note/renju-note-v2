import { describe, expect, it } from "vitest";
import type { PointDto, SearchResultDto } from "@/engine/types";
import type { MateLine } from "@/lib/mate";
import {
  EMPTY_NOTEBOOK,
  analysisOf,
  blackEvaluation,
  blackWinRate,
  latestAnalysis,
  gameInfoIsEmpty,
  looksLikeNotebook,
  mateLines,
  notebookFileName,
  openNotebook,
  parsePoint,
  positionKey,
  toNotebook,
  withAnalysis,
  withComment,
  withMate,
  withoutMate,
  type Notebook,
  type NotebookAnalysis,
} from "./notebook";

const at = (s: string): PointDto[] => (s ? s.split(",").map(parsePoint) : []);

const analysis = (
  name: string,
  version: string | null,
  nodes: number,
): NotebookAnalysis => ({
  engine: { name, version },
  best: "H8",
  pv: ["H8"],
  winRate: 0.6,
  nodes,
  elapsedMs: 1,
  depth: 1,
});

const result = (r: Partial<SearchResultDto>): SearchResultDto => ({
  best: at("H8")[0],
  pv: at("H8,I9"),
  nodes: 10,
  split: { tree: 10, quiescence: 0, mate: 0, leaves: 0 },
  depth: 3,
  value: null,
  winRate: null,
  ...r,
});

const search = {
  engine: { name: "X", version: "1" },
  elapsedMs: 5,
  limits: { timeMs: null, maxNodes: null },
};

describe("the file", () => {
  it("comes back as it was, unknown properties included", () => {
    const file = {
      format: "renju-note",
      version: 1,
      game: { black: { name: "B", rating: 1 }, venue: "V" },
      moves: ["H8", "O15"],
      variations: [["H8", "I9"]],
      positions: [
        { moves: [], comment: "start", mood: "x" },
        { moves: ["H8"], analyses: [analysis("X", null, 3)] },
      ],
      theme: "dark",
    } as unknown as Notebook;
    const data = openNotebook(file);
    expect(toNotebook(data)).toEqual(file);
    const changed = withComment(data, [], "new");
    expect(toNotebook(changed).positions[0]).toEqual({
      moves: [],
      comment: "new",
      mood: "x",
    });
  });

  it("is told from move lists, and named after them", () => {
    expect(looksLikeNotebook('\uFEFF\n{ "format"')).toBe(true);
    expect(looksLikeNotebook("H8,I9")).toBe(false);
    expect(notebookFileName(null)).toBe("game.renju.json");
    expect(notebookFileName("C:\\a\\my.game.txt")).toBe("my.game.renju.json");
    expect(notebookFileName("/a.b/game")).toBe("game.renju.json");
  });
});

it("tells whether any game info is set", () => {
  expect(gameInfoIsEmpty({})).toBe(true);
  expect(gameInfoIsEmpty({ black: undefined, result: "unknown" })).toBe(true);
  expect(gameInfoIsEmpty({ result: "draw" })).toBe(false);
  expect(gameInfoIsEmpty({ white: { name: "W" } })).toBe(false);
});

describe("engine results", () => {
  it("keeps the most nodes for each engine and version", () => {
    const m = at("H8");
    let data = withAnalysis(EMPTY_NOTEBOOK, m, analysis("X", "1", 10));
    expect(withAnalysis(data, m, analysis("X", "1", 9))).toBe(data);
    data = withAnalysis(data, m, { ...analysis("X", "1", 10), depth: 2 });
    data = withAnalysis(data, m, analysis("X", "2", 1));
    data = withAnalysis(data, m, analysis("X", null, 1));
    const kept = data.positions[positionKey(m)].analyses!;
    expect(kept.map((a) => [a.engine.version, a.nodes, a.depth])).toEqual([
      ["1", 10, 2],
      ["2", 1, 1],
      [null, 1, 1],
    ]);
  });

  it("gives a value, or a mate's distance in its place", () => {
    const plain = analysisOf(
      result({ value: 120, winRate: 0.6 }),
      undefined,
      search,
    );
    expect(plain).toMatchObject({ value: 120, winRate: 0.6, best: "H8" });
    expect(plain!.mateIn).toBeUndefined();
    const mate = analysisOf(
      result({ value: -29_996, winRate: 0 }),
      undefined,
      search,
    );
    expect(mate).toMatchObject({ mateIn: -4, winRate: 0 });
    expect(mate!.value).toBeUndefined();
    // Found at the root: neither a value nor nodes of its own.
    const root = analysisOf(
      result({ nodes: 0 }),
      {
        mate: { status: "found", path: at("H8"), end: { kind: "unknown" } },
        mateKind: "vcf",
        threat: { status: "none" },
        threatKind: null,
        defences: [],
        candidates: [],
        nodes: 7,
      },
      search,
    );
    expect(root).toMatchObject({ mateIn: 1, winRate: 1, nodes: 7 });
    expect(analysisOf(result({ best: null }), undefined, search)).toBeNull();
  });

  it("shows the latest, for Black", () => {
    const old = {
      ...analysis("X", "1", 9),
      analyzedAt: "2026-01-01T00:00:00Z",
    };
    const late = {
      ...analysis("Y", "1", 1),
      analyzedAt: "2026-01-02T00:00:00.5Z",
    };
    expect(latestAnalysis({ moves: [], analyses: [late, old] })).toBe(late);
    expect(latestAnalysis(undefined)).toBeNull();
    expect(blackWinRate(old, 0)).toBeCloseTo(0.6);
    expect(blackWinRate(old, 1)).toBeCloseTo(0.4);
    expect(blackEvaluation(old, 1)).toBe("40.0%");
    const mate = (mateIn: number) => ({ ...old, mateIn });
    expect(blackEvaluation(mate(3), 0)).toBe("M3");
    expect(blackEvaluation(mate(-2), 1)).toBe("M2");
    expect(blackEvaluation(mate(3), 1)).toBe("-M3");
    expect(blackEvaluation(mate(-2), 0)).toBe("-M2");
  });
});

describe("mates", () => {
  const line = (extra: string, path: string): MateLine => {
    const stones = at(extra).map((point) => ({
      point,
      player: "white" as const,
    }));
    const end = { kind: "unknown" } as const;
    return {
      run: {
        movesKey: "",
        ply: 1,
        turn: "white",
        query: {
          mode: "vcf",
          attacker: "black",
          limit: 5,
          threatLimit: 2,
          maxNodes: null,
          timeMs: 100,
          shortest: false,
          dropRedundantFour: true,
          first: null,
        },
        answer: { status: "found", path: at(path), end },
        nodes: 5,
        elapsedMs: 6,
      },
      baseMoves: at("H8"),
      extra: stones,
      path: at(path),
      end,
    };
  };

  it("keeps one for each attacker and set of stones", () => {
    let data = withMate(EMPTY_NOTEBOOK, line("A1,B2", "I9"));
    data = withMate(data, line("", "J10"));
    data = withMate(data, line("B2,A1", "K11"));
    const kept = Object.entries(mateLines(data.positions));
    expect(kept.map(([key, l]) => [key, l.path])).toEqual([
      ["7,7|w0,0;w1,1#black", at("K11")],
      ["7,7#black", at("J10")],
    ]);
    const [, first] = kept[0];
    expect(first.run.turn).toBe("white");
    expect(first.run.query.attacker).toBe("black");
    expect(data.positions["H8"].mates![0].query).not.toHaveProperty("first");
    data = withoutMate(data, line("A1,B2", "I9"));
    expect(Object.keys(mateLines(data.positions))).toEqual(["7,7#black"]);
  });
});
