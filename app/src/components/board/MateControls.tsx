import { Eraser, Play, Square, X } from "lucide-react";
import type { MateState } from "@/components/analysis/useMate";
import {
  PURPLE_BUTTON_CLASS,
  STOP_CLASS,
} from "@/components/common/button-styles";
import { ConfirmButton } from "@/components/common/ConfirmButton";
import { IconToggle, TooltipButton } from "@/components/common/TooltipButton";
import { cn } from "@/lib/utils";
import { NumbersIcon, StonePenIcon } from "./icons";
import { MATE_LINE_VIEWS } from "./mate-line-view";
import { MenuChoice, ToolbarMenu } from "./ToolbarMenu";

/** The width shared by the Mate tab's main buttons, one in another's place. */
const MAIN_BUTTON_CLASS = "w-28 max-sm:w-24";

/** The Mate tab's main button: Solve, Stop while the solver runs, and Clear
 * in Mate mode, where the arrows walk the mate. */
export function MateMainButton({
  mate,
  onStop,
}: {
  mate: MateState;
  onStop: () => void;
}) {
  if (mate.mode) {
    return (
      <TooltipButton
        tooltip="Clear the mate and leave Mate mode"
        variant="outline"
        className={cn(MAIN_BUTTON_CLASS, STOP_CLASS)}
        onClick={mate.clearLine}
      >
        <X />
        Clear
      </TooltipButton>
    );
  }
  if (mate.solving) {
    return (
      <TooltipButton
        tooltip="Stop the mate solver"
        variant="outline"
        className={cn(MAIN_BUTTON_CLASS, STOP_CLASS)}
        onClick={onStop}
      >
        <Square className="fill-current" />
        Stop
      </TooltipButton>
    );
  }
  return (
    <TooltipButton
      tooltip={
        mate.solveBlocked ?? "Ask the mate solver with the Mate tab's settings"
      }
      variant="outline"
      className={MAIN_BUTTON_CLASS}
      disabled={mate.solveBlocked !== null}
      onClick={mate.solve}
    >
      <Play />
      Solve
    </TooltipButton>
  );
}

/** At the right of the Mate tab's toolbar: how Mate mode shows the mate, or
 * else the toggles that add stones to the position. */
export function MateSideControls({ mate }: { mate: MateState }) {
  return mate.mode ? (
    <MateLineViewMenu mate={mate} />
  ) : (
    <AddedStonesControls mate={mate} />
  );
}

function MateLineViewMenu({ mate }: { mate: MateState }) {
  const current = MATE_LINE_VIEWS.find((v) => v.id === mate.lineView);
  return (
    <ToolbarMenu
      align="end"
      tooltip={`Mate on the board: ${current?.label}`}
      button={{
        size: "icon",
        "aria-label": "Mate on the board",
        // Purple, as the arrows that walk the mate.
        className: PURPLE_BUTTON_CLASS,
        children: <NumbersIcon />,
      }}
    >
      <MenuChoice
        label="Mate on the board"
        items={MATE_LINE_VIEWS}
        value={mate.lineView}
        onSelect={mate.setLineView}
      />
    </ToolbarMenu>
  );
}

function AddedStonesControls({ mate }: { mate: MateState }) {
  const count = mate.extraStones.length;
  return (
    <div className="flex items-center gap-1">
      {count > 0 && (
        <ConfirmButton
          icon={<Eraser />}
          label="Clear"
          name="Clear the added stones"
          tooltip="Clear the added stones"
          title="Clear the added stones?"
          description={`${
            count === 1
              ? "The stone added to the position is taken away"
              : `The ${count} stones added to the position are taken away`
          }, and the moves can be walked again.`}
          disabled={!mate.canPlace}
          onConfirm={mate.clearExtraStones}
        />
      )}
      {(["black", "white"] as const).map((color) => (
        <IconToggle
          key={color}
          label={`Add ${color} stones`}
          tooltip={
            mate.placing === color
              ? `Adding ${color} stones: click one again to take it away`
              : `Add ${color} stones to the position, for the Mate tab only`
          }
          pressed={mate.placing === color}
          disabled={!mate.canPlace}
          onPressedChange={(on) => mate.setPlacing(on ? color : null)}
        >
          <StonePenIcon color={color} />
        </IconToggle>
      ))}
    </div>
  );
}
