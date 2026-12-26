import { useMemo, useState } from "react";
import type { EngineParamDto, PlayerDto, PresetDto } from "@/engine/types";
import {
  boardMultipvOn,
  boardPresetOf,
  boardThreadsOn,
  playerFromPreset,
  shownEngineParams,
  switchValuesOf,
  withMultipv,
  withThreads,
  type Players,
  type PlayerSettings,
} from "@/lib/players";

/** Until the presets arrive: the "analyze" preset's numbers. */
const INITIAL_PLAYER: PlayerSettings = {
  engine: "alphabeta",
  externalCommand: "",
  turnMs: 0,
  fraction: 0.9,
  maxNodes: 0,
  timePreset: "analyze",
  params: {},
};

/** Black's and White's engine, time control and parameters, and what they
 * can be set to. */
export function usePlayers() {
  const [players, setPlayers] = useState<Players>([
    INITIAL_PLAYER,
    INITIAL_PLAYER,
  ]);
  const [presets, setPresets] = useState<PresetDto[]>([]);
  const [engineParams, setEngineParams] = useState<EngineParamDto[]>([]);

  const switchValues = useMemo(
    () => switchValuesOf(engineParams),
    [engineParams],
  );
  const shownParams = useMemo(
    () => shownEngineParams(engineParams),
    [engineParams],
  );
  const multipv = boardMultipvOn(players);
  const threads = boardThreadsOn(players);

  const setBoth = (change: (s: PlayerSettings) => PlayerSettings) =>
    setPlayers(([black, white]) => [change(black), change(white)]);

  return {
    players,
    setPlayers,
    presets,
    setPresets,
    /** The parameters as the engine reports them. */
    engineParams,
    setEngineParams,
    /** The same with the GUI's defaults, for the settings. */
    shownParams,
    switchValues,
    /** The preset both colours are on, if any. */
    preset: boardPresetOf(players, presets, switchValues),
    /** Whether the engine looks for the best few moves, not one. */
    multipv,
    /** Whether the engine searches with several threads. */
    threads,
    /** Whether it can: not in a browser without shared memory, say. */
    canUseThreads: switchValues.threads > 0,
    /** Puts both colours on `preset`: one set to Manual stays so, and
     * multipv and threads as their switches show. */
    selectPreset: (preset: PresetDto) =>
      setBoth((s) => {
        const player = playerFromPreset(preset, s.externalCommand);
        return {
          ...player,
          manual: s.manual,
          params: withThreads(
            withMultipv(player.params, multipv ? switchValues.multipv : 0),
            threads ? switchValues.threads : 0,
          ),
        };
      }),
    setMultipv: (on: boolean) =>
      setBoth((s) => ({
        ...s,
        params: withMultipv(s.params, on ? switchValues.multipv : 0),
      })),
    setThreads: (on: boolean) =>
      setBoth((s) => ({
        ...s,
        params: withThreads(s.params, on ? switchValues.threads : 0),
      })),
    setPlayer: (color: PlayerDto, next: PlayerSettings) =>
      setPlayers(([black, white]) =>
        color === "black" ? [next, white] : [black, next],
      ),
  };
}

export type PlayersState = ReturnType<typeof usePlayers>;
