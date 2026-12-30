import { Goal, ListOrdered, Rocket } from "lucide-react";
import { IconToggle, TooltipButton } from "@/components/common/TooltipButton";
import { canStart, startTooltip } from "./EngineControls";

/** The Playbook tab's buttons: the Mate and the Engine tab, to read the
 * board's position there. */
export function BookControls({
  engineSides,
  onMate,
  onEngine,
}: {
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  /** Goes to the Mate tab and solves the board's position there. */
  onMate: () => void;
  /** Goes to the Engine tab and starts the engine there. */
  onEngine: () => void;
}) {
  return (
    <div className="flex gap-1">
      <TooltipButton
        tooltip="Look for a mate with the Mate tab's settings"
        variant="outline"
        className="w-28 max-sm:w-24"
        onClick={onMate}
      >
        <Goal />
        Mate
      </TooltipButton>
      <TooltipButton
        tooltip={
          canStart(engineSides)
            ? startTooltip(engineSides)
            : "Open the Engine tab"
        }
        variant="outline"
        className="w-28 max-sm:w-24"
        onClick={onEngine}
      >
        <Rocket />
        Engine
      </TooltipButton>
    </div>
  );
}

/** Whether the book's moves are on the board. */
export function BookMovesToggle({
  shown,
  onChange,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
}) {
  return (
    <IconToggle
      label="Book moves overlay"
      tooltip={shown ? "Book moves overlay: on" : "Book moves overlay: off"}
      pressed={shown}
      onPressedChange={onChange}
    >
      <ListOrdered />
    </IconToggle>
  );
}
