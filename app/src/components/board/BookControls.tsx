import { Percent, Rocket } from "lucide-react";
import { IconToggle, TooltipButton } from "@/components/common/TooltipButton";
import { canStart, startTooltip } from "./EngineControls";

/** Goes to the Engine tab and starts the engine there, to read the board's
 * position itself. */
export function OpenEngineButton({
  engineSides,
  onClick,
}: {
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  onClick: () => void;
}) {
  return (
    <TooltipButton
      tooltip={
        canStart(engineSides)
          ? startTooltip(engineSides)
          : "Open the Engine tab"
      }
      variant="outline"
      className="w-28 max-sm:w-24"
      onClick={onClick}
    >
      <Rocket />
      Engine
    </TooltipButton>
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
      <Percent />
    </IconToggle>
  );
}
