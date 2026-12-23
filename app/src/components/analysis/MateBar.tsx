import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/board/BoardControls";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  MATE_ATTACKERS,
  type MateAttacker,
} from "@/components/analysis/MatePanel";
import { SOLVE_MODES, type SolveModeDto } from "@/engine/types";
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
  const paramsTooltip = showParams ? "Hide the parameters" : "Parameters";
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={paramsTooltip}
              aria-expanded={showParams}
              // Purple while some parameter is off its default, open or not.
              className={cn("ml-auto", paramsChanged && PURPLE_BUTTON_CLASS)}
              onClick={() => onToggleParams(!showParams)}
            >
              <SlidersHorizontal />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{paramsTooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            {/* A span keeps the tooltip while the button is disabled. */}
            <span className="flex">
              <Button
                variant="outline"
                size="icon"
                aria-label="Reset the parameters"
                disabled={!paramsChanged}
                onClick={onResetParams}
              >
                <RotateCcw />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Reset the parameters</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
