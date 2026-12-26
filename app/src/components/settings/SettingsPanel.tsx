import { ArrowLeftRight } from "lucide-react";
import { Fragment } from "react";
import { EngineSection } from "@/components/settings/EngineSection";
import { ParamsSection } from "@/components/settings/ParamsSection";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { EngineParamDto, PresetDto } from "@/engine/types";
import {
  isPresetPlayer,
  swapPresetParams,
  timePresetOf,
  type PlayerSettings,
  type SwitchValues,
} from "@/lib/players";
import { cn } from "@/lib/utils";

export interface SettingsPanelProps {
  /** Opens a file dialog for an external engine; absent where external
   * engines cannot run (the browser, mobile). */
  onPickExternal?: () => Promise<string | null>;
  presets: PresetDto[];
  engineParams: EngineParamDto[];
  /** What the Engine tab's switches set when on. */
  switchValues: SwitchValues;
  players: [PlayerSettings, PlayerSettings];
  onChange: (idx: 0 | 1, next: PlayerSettings) => void;
  /** Black and White side by side, or on tabs of their own. */
  layout?: "columns" | "tabs";
}

const SIDES = [
  { idx: 0 as const, label: "Black", stone: "bg-neutral-950" },
  { idx: 1 as const, label: "White", stone: "bg-neutral-50" },
];

/** Per-colour engine settings: which engine, its time control and the
 * built-in engine's search parameters. Black on the left and White on the
 * right, or on a tab each. */
export function SettingsPanel({
  onPickExternal,
  presets,
  engineParams,
  switchValues,
  players,
  onChange,
  layout = "columns",
}: SettingsPanelProps) {
  const column = (s: (typeof SIDES)[number]) => (
    <PlayerColumn
      side={s}
      onPickExternal={onPickExternal}
      presets={presets}
      engineParams={engineParams}
      switchValues={switchValues}
      player={players[s.idx]}
      other={players[s.idx === 0 ? 1 : 0]}
      onChange={(next) => onChange(s.idx, next)}
    />
  );

  if (layout === "tabs") {
    return (
      <Tabs defaultValue="black" className="min-h-0 flex-1 gap-4">
        <TabsList className="w-full shrink-0">
          {SIDES.map((s) => (
            <TabsTrigger key={s.idx} value={s.label.toLowerCase()}>
              <StoneDot stone={s.stone} />
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {SIDES.map((s) => (
          <TabsContent
            key={s.idx}
            value={s.label.toLowerCase()}
            className="min-h-0 overflow-y-auto"
          >
            {column(s)}
          </TabsContent>
        ))}
      </Tabs>
    );
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-6 overflow-y-auto">
      {SIDES.map((s) => (
        <Fragment key={s.idx}>
          {s.idx === 1 && (
            <Separator orientation="vertical" className="h-auto self-stretch" />
          )}
          {column(s)}
        </Fragment>
      ))}
    </div>
  );
}

/** A stone in its real colour, whatever the theme. */
function StoneDot({ stone, className }: { stone: string; className?: string }) {
  return (
    <span
      className={cn(
        "size-3.5 shrink-0 rounded-full border border-neutral-500",
        stone,
        className,
      )}
    />
  );
}

function PlayerColumn({
  side,
  onPickExternal,
  presets,
  engineParams,
  switchValues,
  player,
  other,
  onChange,
}: {
  side: (typeof SIDES)[number];
  onPickExternal?: () => Promise<string | null>;
  presets: PresetDto[];
  engineParams: EngineParamDto[];
  switchValues: SwitchValues;
  player: PlayerSettings;
  other: PlayerSettings;
  onChange: (next: PlayerSettings) => void;
}) {
  const update = (patch: Partial<PlayerSettings>) =>
    onChange({ ...player, ...patch });
  const custom =
    !player.manual &&
    !presets.some((p) => isPresetPlayer(player, p, switchValues));
  const otherLabel = side.idx === 0 ? "White" : "Black";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <StoneDot stone={side.stone} className="size-4" />
        {/* Below the dialog's title (text-lg). */}
        <h2 className="text-base font-semibold">{side.label}</h2>
        {custom && (
          <span className="text-xs text-muted-foreground">(Custom)</span>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() =>
                // Keep this side's external engine when the other has none.
                onChange({
                  ...other,
                  externalCommand:
                    other.externalCommand || player.externalCommand,
                })
              }
            >
              <ArrowLeftRight />
              Copy from {otherLabel}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Give {side.label} {otherLabel}&apos;s settings
          </TooltipContent>
        </Tooltip>
      </div>

      <EngineSection
        onPickExternal={onPickExternal}
        player={player}
        onChange={onChange}
      />
      <Separator />
      {player.manual ? (
        <p className="text-sm text-muted-foreground">
          You play {side.label} by clicking the board on its turns.
        </p>
      ) : (
        <>
          <PresetSection presets={presets} player={player} update={update} />
          <Separator />
          <ParamsSection
            presets={presets}
            engineParams={engineParams}
            player={player}
            update={update}
          />
        </>
      )}
    </div>
  );
}

function PresetSection({
  presets,
  player,
  update,
}: {
  presets: PresetDto[];
  player: PlayerSettings;
  update: (patch: Partial<PlayerSettings>) => void;
}) {
  const active = timePresetOf(player, presets);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Preset</h3>
      <div className="flex flex-wrap items-center gap-1">
        {presets.map((p) => (
          <Tooltip key={p.name}>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant={active?.name === p.name ? "secondary" : "ghost"}
                className={cn(active?.name === p.name && "ring-1 ring-border")}
                onClick={() =>
                  update({
                    turnMs: p.turnMs,
                    fraction: p.fraction,
                    maxNodes: p.maxNodes,
                    timePreset: p.name,
                    params: swapPresetParams(player.params, active, p),
                  })
                }
              >
                {p.label}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{p.summary}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </section>
  );
}
