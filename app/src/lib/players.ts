import type {
  EngineKind,
  EngineParamDto,
  ParamOverrides,
  PlayerDto,
  PresetDto,
} from "@/engine/types";

/** What one colour plays with when the engine moves for it. */
export interface PlayerSettings {
  engine: EngineKind;
  /** A person plays this colour, also in Auto mode; `engine` and the rest
   * are kept for switching back. */
  manual?: boolean;
  /** Kept while the built-in engine is selected, for switching back. */
  externalCommand: string;
  /** Time control: full turn, the share AlphaBeta uses, and a node cap;
   * 0 for no time limit or no cap (`analyze`). */
  turnMs: number;
  fraction: number;
  maxNodes: number;
  /** The preset last picked for the time control: which one to show when
   * presets share the same numbers. */
  timePreset?: string;
  /** Changes to the built-in engine's parameters; empty for the defaults. */
  params: ParamOverrides;
}

/** The engine's presets the GUI offers, in this order, some under a name,
 * label and summary of the GUI's own (the name is what `--preset` takes). */
const SHOWN_PRESETS: {
  engineName: string;
  name?: string;
  label?: string;
  summary?: string;
}[] = [
  {
    engineName: "analyze",
    label: "∞",
    summary: "Analysis: searches until stopped",
  },
  {
    engineName: "measure",
    name: "2s",
    label: "2s",
    summary: "2 seconds a move",
  },
  { engineName: "5s" },
  { engineName: "10s" },
  { engineName: "30s" },
];

/** The presets to offer out of those the engine reports. None sets
 * `multipv`: it has a switch of its own (`withMultipv`). */
export function shownPresets(presets: PresetDto[]): PresetDto[] {
  return SHOWN_PRESETS.flatMap(({ engineName, name, label, summary }) => {
    const p = presets.find((q) => q.name === engineName);
    return p
      ? [
          {
            ...p,
            params: withMultipv(p.params, 0),
            name: name ?? p.name,
            label: label ?? p.label,
            summary: summary ?? p.summary,
          },
        ]
      : [];
  });
}

/** `params` with `multipv` set to `value`; 0, its default, is off. */
export function withMultipv(
  params: ParamOverrides,
  value: number,
): ParamOverrides {
  const { multipv: _, ...rest } = params;
  return value > 0 ? { ...rest, multipv: value } : rest;
}

/** The most `multipv` takes: what its switch sets when on. */
export function maxMultipv(engineParams: EngineParamDto[]): number {
  return engineParams.find((p) => p.name === "multipv")?.max ?? 0;
}

/** Whether a search with `params` reads several root moves exactly. */
export function multipvOn(params: ParamOverrides): boolean {
  return (params.multipv ?? 0) > 1;
}

export function playerFromPreset(
  preset: PresetDto,
  externalCommand: string,
): PlayerSettings {
  return {
    engine: "alphabeta",
    externalCommand,
    turnMs: preset.turnMs,
    fraction: preset.fraction,
    maxNodes: preset.maxNodes,
    timePreset: preset.name,
    params: { ...preset.params },
  };
}

/** `params` with the parameters `from` set swapped for those `to` sets:
 * picking another preset's time control keeps the player's own changes. */
export function swapPresetParams(
  params: ParamOverrides,
  from: PresetDto | null,
  to: PresetDto,
): ParamOverrides {
  const next = { ...params };
  for (const [name, value] of Object.entries(from?.params ?? {})) {
    if (next[name] === value) delete next[name];
  }
  return { ...next, ...to.params };
}

/** The preset whose time control the player uses, if any. */
export function timePresetOf(
  s: PlayerSettings,
  presets: PresetDto[],
): PresetDto | null {
  const matching = presets.filter(
    (p) =>
      p.turnMs === s.turnMs &&
      p.fraction === s.fraction &&
      p.maxNodes === s.maxNodes,
  );
  return matching.find((p) => p.name === s.timePreset) ?? matching[0] ?? null;
}

/** Whether the player is exactly `preset`: the built-in engine with the
 * preset's parameters and time control, and `multipv` as its switch sets it,
 * off or at `multipvMax`. */
export function isPresetPlayer(
  s: PlayerSettings,
  preset: PresetDto,
  multipvMax: number,
): boolean {
  const params =
    s.params.multipv === multipvMax ? withMultipv(s.params, 0) : s.params;
  return (
    s.engine === "alphabeta" &&
    sameParams(params, preset.params) &&
    timePresetOf(s, [preset]) !== null
  );
}

function sameParams(a: ParamOverrides, b: ParamOverrides): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k])
  );
}

/** The players the board's settings are read from: a colour set to Manual
 * counts only when both are. */
function countedPlayers(players: Players): PlayerSettings[] {
  const engines = players.filter((s) => !s.manual);
  return engines.length > 0 ? engines : players;
}

/** Whether `multipv` is on for both players. */
export function boardMultipvOn(players: Players): boolean {
  return countedPlayers(players).every((s) => multipvOn(s.params));
}

/** The preset both players are, with the same `multipv`, or `null` for
 * "Custom". */
export function boardPresetOf(
  players: Players,
  presets: PresetDto[],
  multipvMax: number,
): PresetDto | null {
  const counted = countedPlayers(players);
  const multipv = counted[0].params.multipv;
  if (counted.some((s) => s.params.multipv !== multipv)) return null;
  return (
    counted
      .map((s) => timePresetOf(s, presets))
      .filter((p): p is PresetDto => p !== null)
      .find((p) => counted.every((s) => isPresetPlayer(s, p, multipvMax))) ??
    null
  );
}

/** Node and time limits of a search for this player: `timeMs` null for no
 * time limit (the search runs until stopped), `maxNodes` 0 for no cap. */
export function playerLimits(s: PlayerSettings): {
  maxNodes: number;
  timeMs: number | null;
} {
  if (s.turnMs === 0) return { maxNodes: s.maxNodes, timeMs: null };
  const timeMs =
    s.engine === "external" ? s.turnMs : Math.round(s.turnMs * s.fraction);
  return { maxNodes: s.maxNodes, timeMs };
}

export function engineDisplayName(s: PlayerSettings): string {
  if (s.engine === "alphabeta") return "AlphaBeta";
  const first = s.externalCommand.trim().split(/\s+/)[0] ?? "";
  return first.split("/").pop() || "external";
}

/** Black's and White's settings, in this order. */
export type Players = [PlayerSettings, PlayerSettings];

export function playerOf(players: Players, color: PlayerDto): PlayerSettings {
  return players[color === "black" ? 0 : 1];
}

/** A player without a time limit or node cap (`analyze`): its search runs
 * until stopped, so one that ends by itself (a mate found) is not played in
 * Auto mode; the move waits for Play now. */
export function analyzesOnly(s: PlayerSettings): boolean {
  const { maxNodes, timeMs } = playerLimits(s);
  return timeMs === null && maxNodes === 0;
}
