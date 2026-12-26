import { SlidersHorizontal } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { IconButton } from "@/components/common/TooltipButton";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import type { PresetDto } from "@/engine/types";
import { cn } from "@/lib/utils";

export interface PresetBarProps {
  presets: PresetDto[];
  /** The preset both colours are set to, or `null` for Custom. */
  preset: PresetDto | null;
  onSelectPreset: (preset: PresetDto) => void;
  /** Whether `multipv` is on, for both colours. */
  multipv: boolean;
  onMultipvChange: (on: boolean) => void;
  /** Whether the engine searches with several threads, for both colours. */
  threads: boolean;
  onThreadsChange: (on: boolean) => void;
  /** Whether the engine can: else the switch is disabled. */
  canUseThreads: boolean;
  /** Custom: the players' settings are no single preset; opens Settings. */
  onSelectCustom: () => void;
}

/** The engine's time control, at the top of the Engine tab: a preset for
 * both colours, the `multipv` and `threads` switches, and at the right Custom,
 * which opens Settings. */
export function PresetBar({
  presets,
  preset,
  onSelectPreset,
  multipv,
  onMultipvChange,
  threads,
  onThreadsChange,
  canUseThreads,
  onSelectCustom,
}: PresetBarProps) {
  return (
    <div className="@container">
      <div className="flex items-center gap-2 @max-md:gap-1 @max-[21rem]:[&_[role=radio]]:px-1.5">
        <Segmented
          aria-label="Time control"
          items={presets.map((p) => ({
            value: p.name,
            label: p.label,
            hint: p.summary,
          }))}
          value={preset?.name ?? null}
          onValueChange={(name) => {
            const p = presets.find((p) => p.name === name);
            if (p) onSelectPreset(p);
          }}
        />
        <label
          title="Read every candidate's exact value, not only the best move's"
          className="ml-3 flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground @max-md:ml-1.5 @max-md:gap-0.5 @max-md:text-xs @max-[21rem]:flex-col @max-[21rem]:gap-0"
        >
          Multi PV
          <Switch checked={multipv} onCheckedChange={onMultipvChange} />
        </label>
        <label
          title={
            canUseThreads
              ? "Search with several threads, not only one"
              : "Several threads are not available here"
          }
          className="ml-1 flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground @max-md:ml-0 @max-md:gap-0.5 @max-md:text-xs @max-[21rem]:flex-col @max-[21rem]:gap-0"
        >
          Threads
          <Switch
            checked={threads}
            disabled={!canUseThreads}
            onCheckedChange={onThreadsChange}
          />
        </label>
        <div className="ml-auto">
          <IconButton
            tooltip="Custom: engine, time control and parameters per colour"
            label="Custom"
            aria-pressed={preset === null}
            // Purple while the settings are no single preset.
            className={cn(preset === null && PURPLE_BUTTON_CLASS)}
            onClick={onSelectCustom}
          >
            <SlidersHorizontal />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
