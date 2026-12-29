import {
  Ban,
  ChevronUp,
  Gauge,
  Play,
  Route,
  Slash,
  Square,
  Target,
} from "lucide-react";
import { PLAY_CLASS, STOP_CLASS } from "@/components/common/button-styles";
import { TooltipButton } from "@/components/common/TooltipButton";
import {
  OVERLAY_LABELS,
  OVERLAY_MENU,
  type BoardOverlay,
} from "@/lib/board-marks";
import { cn } from "@/lib/utils";
import { MenuChoice, ToolbarMenu } from "./ToolbarMenu";

/** Play and Stop share a width so the gap between them sits at the center;
 * on narrow screens they drop their labels. */
const PAIR_BUTTON_CLASS = "w-22 max-sm:w-12";
const PAIR_LABEL_CLASS = "max-sm:sr-only";

/** Whether Start has the engine play some colour: `engineSides` are those
 * it plays, not set to Manual. */
export function canStart(engineSides: [boolean, boolean]): boolean {
  return engineSides[0] || engineSides[1];
}

/** What Start does. */
export function startTooltip([black, white]: [boolean, boolean]): string {
  if (black && white) return "The engine plays both colours";
  if (black) return "The engine plays Black; you play White";
  if (white) return "The engine plays White; you play Black";
  return "Both colours are Manual in Settings";
}

/** The Engine tab's Start, or Play and Stop once started. */
export function EngineControls({
  autoPlaying,
  engineSides,
  canPlayNow,
  onStart,
  onStop,
  onPlayNow,
}: {
  /** After Start: the engine plays its colours. */
  autoPlaying: boolean;
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  /** The engine has a move ready that Play can make at once. */
  canPlayNow: boolean;
  onStart: () => void;
  onStop: () => void;
  /** Plays the engine's current best move, the engine playing on. */
  onPlayNow: () => void;
}) {
  if (!autoPlaying) {
    return (
      <TooltipButton
        tooltip={startTooltip(engineSides)}
        variant="outline"
        className="w-28 max-sm:w-24"
        disabled={!canStart(engineSides)}
        onClick={onStart}
      >
        <Play />
        Start
      </TooltipButton>
    );
  }
  return (
    // The gap between the two aligns with the board's center.
    <div className="grid grid-cols-2 gap-1">
      <TooltipButton
        tooltip="Play the engine's current best move"
        variant="outline"
        className={cn(PAIR_BUTTON_CLASS, PLAY_CLASS)}
        disabled={!canPlayNow}
        onClick={onPlayNow}
      >
        <Play className="fill-current" />
        <span className={PAIR_LABEL_CLASS}>Play</span>
      </TooltipButton>
      <TooltipButton
        tooltip="Stop the engine playing"
        variant="outline"
        className={cn(PAIR_BUTTON_CLASS, STOP_CLASS)}
        onClick={onStop}
      >
        <Square className="fill-current" />
        <span className={PAIR_LABEL_CLASS}>Stop</span>
      </TooltipButton>
    </div>
  );
}

const OVERLAY_ICONS: Record<BoardOverlay, React.ReactNode> = {
  none: <Ban />,
  eval: <Gauge />,
  pv: <Route />,
  candidates: <Target />,
  segments: <Slash />,
};

const OVERLAYS = OVERLAY_MENU.map((item) => ({
  ...item,
  icon: OVERLAY_ICONS[item.id],
}));

/** What of the engine's search, or of the position, is on the board. */
export function OverlayMenu({
  overlay,
  onSelect,
}: {
  overlay: BoardOverlay;
  onSelect: (overlay: BoardOverlay) => void;
}) {
  return (
    <ToolbarMenu
      align="end"
      tooltip="Overlay"
      button={{
        // Tighter on narrow screens, to fit the label beside the icon.
        className: "max-w-full max-sm:gap-1 max-sm:has-[>svg]:px-2",
        children: (
          <>
            {OVERLAY_ICONS[overlay]}
            <span className="truncate">{OVERLAY_LABELS[overlay]}</span>
            <ChevronUp />
          </>
        ),
      }}
    >
      <MenuChoice
        label="Overlay"
        items={OVERLAYS}
        value={overlay}
        onSelect={onSelect}
      />
    </ToolbarMenu>
  );
}
