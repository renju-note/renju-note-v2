import { useState } from "react";
import type { EngineParamDto, PlayerDto, PresetDto } from "@/engine/types";
import {
  boardMultipvOn,
  boardPresetOf,
  maxMultipv,
  playerFromPreset,
  withMultipv,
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

  const multipvMax = maxMultipv(engineParams);
  const multipv = boardMultipvOn(players);

  const setBoth = (change: (s: PlayerSettings) => PlayerSettings) =>
    setPlayers(([black, white]) => [change(black), change(white)]);

  return {
    players,
    setPlayers,
    presets,
    setPresets,
    engineParams,
    setEngineParams,
    /** The preset both colours are on, if any. */
    preset: boardPresetOf(players, presets, multipvMax),
    /** Whether the engine looks for the best few moves, not one. */
    multipv,
    /** Puts both colours on `preset`: one set to Manual stays so, and
     * multipv as its switch shows. */
    selectPreset: (preset: PresetDto) =>
      setBoth((s) => {
        const player = playerFromPreset(preset, s.externalCommand);
        return {
          ...player,
          manual: s.manual,
          params: withMultipv(player.params, multipv ? multipvMax : 0),
        };
      }),
    setMultipv: (on: boolean) =>
      setBoth((s) => ({
        ...s,
        params: withMultipv(s.params, on ? multipvMax : 0),
      })),
    setPlayer: (color: PlayerDto, next: PlayerSettings) =>
      setPlayers(([black, white]) =>
        color === "black" ? [next, white] : [black, next],
      ),
  };
}

export type PlayersState = ReturnType<typeof usePlayers>;
