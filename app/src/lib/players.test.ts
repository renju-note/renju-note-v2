import { describe, expect, it } from "vitest";
import type { EngineParamDto, PresetDto } from "@/engine/types";
import {
  boardPresetOf,
  boardThreadsOn,
  defaultThreads,
  playerFromPreset,
  searchParams,
  shownEngineParams,
  switchValuesOf,
  withThreads,
  type Players,
} from "./players";

const param = (
  name: string,
  defaultValue: number,
  max: number,
): EngineParamDto => ({ name, group: "", summary: "", defaultValue, max });

const PARAMS = [param("threads", 4, 8), param("multipv", 0, 225)];

const PRESET: PresetDto = {
  name: "5s",
  label: "5s",
  summary: "",
  turnMs: 5000,
  fraction: 0.9,
  maxNodes: 0,
  params: {},
};

const player = (threads: number) => {
  const p = playerFromPreset(PRESET, "");
  return { ...p, params: withThreads(p.params, threads) };
};

describe("threads", () => {
  it("searches with one thread unless set", () => {
    expect(searchParams({}, PARAMS)).toEqual({ threads: 1 });
    expect(searchParams({ threads: 4 }, PARAMS)).toEqual({ threads: 4 });
    expect(shownEngineParams(PARAMS)[0].defaultValue).toBe(1);
  });

  it("is not sent to an engine without it", () => {
    expect(searchParams({}, [PARAMS[1]])).toEqual({});
  });

  it("switches on to the engine's default, where that is several", () => {
    expect(defaultThreads(PARAMS)).toBe(4);
    expect(defaultThreads([param("threads", 1, 2)])).toBe(0);
    expect(defaultThreads([])).toBe(0);
  });

  it("keeps the preset with its switch on or off, for both colours", () => {
    const on = switchValuesOf(PARAMS);
    const presetOf = (black: number, white: number) => {
      const players: Players = [player(black), player(white)];
      return boardPresetOf(players, [PRESET], on)?.name ?? null;
    };
    expect(presetOf(0, 0)).toBe("5s");
    expect(presetOf(4, 4)).toBe("5s");
    expect(presetOf(3, 3)).toBeNull();
    expect(presetOf(4, 0)).toBeNull();
    expect(boardThreadsOn([player(0), player(0)])).toBe(false);
    expect(boardThreadsOn([player(4), player(4)])).toBe(true);
  });
});
