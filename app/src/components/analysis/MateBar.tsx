import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import {
  MATE_ATTACKERS,
  type MateAttacker,
} from "@/components/analysis/mate-form";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { IconButton } from "@/components/common/TooltipButton";
import type { SolveModeDto } from "@/engine/types";
import { SOLVE_MODES } from "@/lib/mate";
import { cn } from "@/lib/utils";

/** The top row of the Mate tab: the solver's mode and the attacker, and at
 * the right the toggle of its parameters, shown in a frame under the row,
 * and their Reset. */
export function MateBar({
  mode,
  onSelectMode,
  attacker,
  onSelectAttacker,
  showParams,
  onToggleParams,
  paramsChanged,
  onResetParams,
}: {
  mode: SolveModeDto;
  onSelectMode: (mode: SolveModeDto) => void;
  attacker: MateAttacker;
  onSelectAttacker: (attacker: MateAttacker) => void;
  showParams: boolean;
  onToggleParams: (show: boolean) => void;
  /** Some parameter is off its default. */
  paramsChanged: boolean;
  onResetParams: () => void;
}) {
  return (
    <div className="@container">
      <div className="flex items-center gap-1.5 @max-[21rem]:gap-1 @max-[21rem]:[&_[role=radio]]:px-1">
        <Segmented
          aria-label="Mode of the mate solver"
          items={SOLVE_MODES.map((m) => ({ value: m.id, label: m.label }))}
          value={mode}
          onValueChange={onSelectMode}
        />
        <Segmented
          aria-label="Attacker"
          items={MATE_ATTACKERS.map((a) => ({
            value: a.id,
            label: a.label,
            hint:
              a.id === "auto"
                ? "The attacker is the side to move"
                : `${a.label} attacks`,
          }))}
          value={attacker}
          onValueChange={onSelectAttacker}
        />
        <div className="ml-auto flex items-center gap-[inherit]">
          <IconButton
            tooltip={showParams ? "Hide the parameters" : "Parameters"}
            aria-expanded={showParams}
            // Purple while some parameter is off its default, open or not.
            className={cn(paramsChanged && PURPLE_BUTTON_CLASS)}
            onClick={() => onToggleParams(!showParams)}
          >
            <SlidersHorizontal />
          </IconButton>
          <IconButton
            tooltip="Reset the parameters"
            disabled={!paramsChanged}
            onClick={onResetParams}
          >
            <RotateCcw />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
