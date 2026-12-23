import { SlidersHorizontal } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/board/BoardControls";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  /** Custom: the players' settings are no single preset; opens Settings. */
  onSelectCustom: () => void;
}

/** The engine's time control, at the top of the Engine tab: a preset for
 * both colours, the `multipv` switch, and at the right Custom, which opens
 * Settings. */
export function PresetBar({
  presets,
  preset,
  onSelectPreset,
  multipv,
  onMultipvChange,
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
          className="ml-3 flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground @max-md:ml-1.5 @max-md:gap-0.5 @max-md:text-xs"
        >
          Multi PV
          <Switch checked={multipv} onCheckedChange={onMultipvChange} />
        </label>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Custom"
              aria-pressed={preset === null}
              className={cn(
                "ml-auto shrink-0",
                // Purple while the settings are no single preset.
                preset === null && PURPLE_BUTTON_CLASS,
              )}
              onClick={onSelectCustom}
            >
              <SlidersHorizontal />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Custom: engine, time control and parameters per colour
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
