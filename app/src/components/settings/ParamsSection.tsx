import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { NumberField } from "@/components/settings/NumberField";
import { ParamName } from "@/components/settings/ParamName";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { EngineParamDto, PresetDto } from "@/engine/types";
import type { PlayerSettings } from "@/lib/players";
import { cn } from "@/lib/utils";

type UpdatePlayer = (patch: Partial<PlayerSettings>) => void;

/** One row of the Parameters section. */
interface ParamRow {
  name: string;
  summary: string;
  value: number;
  /** What the row's reset button goes back to. */
  defaultValue: number;
  min: number;
  max: number;
  disabled?: boolean;
  set: (value: number) => void;
}

/** The time control's numbers, as rows; their defaults are the preset last
 * picked. The external engine gets the whole turn and has no node cap. */
function timeRows(
  base: PresetDto | null,
  player: PlayerSettings,
  update: UpdatePlayer,
): ParamRow[] {
  const external = player.engine === "external";
  return [
    {
      name: "turn_ms",
      summary: "Time for one move in milliseconds; 0: no time limit",
      value: player.turnMs,
      defaultValue: base?.turnMs ?? player.turnMs,
      min: 0,
      max: 3_600_000,
      set: (v) => update({ turnMs: v }),
    },
    {
      name: "alphabeta_share",
      summary: external
        ? "The external engine gets the whole turn"
        : "Share of the turn AlphaBeta searches, in percent",
      value: Math.round(player.fraction * 100),
      defaultValue: Math.round((base?.fraction ?? player.fraction) * 100),
      min: 1,
      max: 100,
      disabled: external,
      set: (v) => update({ fraction: v / 100 }),
    },
    {
      name: "max_nodes",
      summary: external
        ? "The external engine has no node cap"
        : "Node cap of one search; 0: no cap",
      value: player.maxNodes,
      defaultValue: base?.maxNodes ?? player.maxNodes,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      disabled: external,
      set: (v) => update({ maxNodes: v }),
    },
  ];
}

/** The parameters by their group, in the order they come in. */
function groupsOf(params: EngineParamDto[]): [string, EngineParamDto[]][] {
  const groups = new Map<string, EngineParamDto[]>();
  for (const p of params) {
    groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
  }
  return [...groups];
}

/** Whether a row in use is off its default. */
function isChanged(row: ParamRow): boolean {
  return !row.disabled && row.value !== row.defaultValue;
}

/** The time control's numbers and the built-in engine's parameters. */
export function ParamsSection({
  presets,
  engineParams,
  player,
  update,
}: {
  presets: PresetDto[];
  engineParams: EngineParamDto[];
  player: PlayerSettings;
  update: UpdatePlayer;
}) {
  const groups = useMemo(() => groupsOf(engineParams), [engineParams]);

  const setParam = (p: EngineParamDto, value: number) => {
    const next = { ...player.params };
    if (value === p.defaultValue) {
      delete next[p.name];
    } else {
      next[p.name] = value;
    }
    update({ params: next });
  };

  // Like the time control, the parameters' defaults are the preset last
  // picked: the engine's own defaults with the preset's changes.
  const base =
    presets.find((p) => p.name === player.timePreset) ?? presets[0] ?? null;
  const time = timeRows(base, player, update);
  const rowGroups: [string, ParamRow[]][] = [["Time control", time]];
  const alphabeta = player.engine === "alphabeta";
  if (alphabeta) {
    for (const [group, params] of groups) {
      rowGroups.push([
        group,
        params.map((p): ParamRow => {
          const defaultValue = base?.params[p.name] ?? p.defaultValue;
          return {
            name: p.name,
            summary: `${p.summary} (default ${defaultValue}, up to ${p.max})`,
            value: player.params[p.name] ?? p.defaultValue,
            defaultValue,
            min: 0,
            max: p.max,
            set: (v) => setParam(p, v),
          };
        }),
      ]);
    }
  }
  const changed = rowGroups
    .flatMap(([, rows]) => rows)
    .filter(isChanged).length;
  // Only what the rows show: the external engine keeps its hidden numbers.
  const resetAll = () =>
    update({
      turnMs: time[0].defaultValue,
      ...(alphabeta && {
        fraction: time[1].defaultValue / 100,
        maxNodes: time[2].defaultValue,
        params: { ...base?.params },
      }),
    });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">Parameters</h3>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {changed === 0 ? "all defaults" : `${changed} changed`}
        </span>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={changed === 0}
          onClick={resetAll}
        >
          <RotateCcw />
          Reset
        </Button>
      </div>
      {rowGroups.map(([group, rows]) => (
        <div key={group} className="flex flex-col gap-1">
          <h4 className="text-xs font-medium text-muted-foreground">{group}</h4>
          {rows.map((r) => (
            <ParamRowView key={r.name} row={r} />
          ))}
        </div>
      ))}
    </section>
  );
}

function ParamRowView({ row }: { row: ParamRow }) {
  const modified = isChanged(row);
  return (
    <div className="flex items-center gap-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "min-w-0 flex-1 font-mono text-xs leading-tight wrap-anywhere",
              modified && "font-semibold text-blue-700 dark:text-blue-300",
              row.disabled && "text-muted-foreground",
            )}
          >
            <ParamName name={row.name} />
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">{row.summary}</TooltipContent>
      </Tooltip>
      <NumberField
        className="h-7 w-24 text-right font-mono text-xs md:text-xs"
        value={row.value}
        min={row.min}
        max={row.max}
        disabled={row.disabled}
        onCommit={row.set}
      />
      <Button
        size="icon"
        variant="ghost"
        className="size-7"
        disabled={!modified}
        onClick={() => row.set(row.defaultValue)}
        aria-label={`Reset ${row.name}`}
      >
        <RotateCcw />
      </Button>
    </div>
  );
}
