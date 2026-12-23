import { TooltipButton } from "@/components/common/TooltipButton";
import { TABS, type TabId } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { canStart, startTooltip } from "./EngineControls";

/** The Notebook tab's buttons, to the other tabs. */
export function NotebookControls({
  engineSides,
  besideTabMenu,
  onEngine,
  onMate,
  onDatabase,
}: {
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  /** The tab menu is in the row too, and needs room for its label. */
  besideTabMenu: boolean;
  /** Goes to the Engine tab and starts the engine there. */
  onEngine: () => void;
  /** Goes to the Mate tab and solves the board's position there. */
  onMate: () => void;
  onDatabase: () => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1">
      <OpenTabButton
        tab="engine"
        besideTabMenu={besideTabMenu}
        tooltip={startTooltip(engineSides)}
        disabled={!canStart(engineSides)}
        onClick={onEngine}
      />
      <OpenTabButton
        tab="mate"
        besideTabMenu={besideTabMenu}
        tooltip="Look for a mate with the Mate tab's settings"
        onClick={onMate}
      />
      <OpenTabButton
        tab="database"
        besideTabMenu={besideTabMenu}
        tooltip="Look the position up in the database"
        onClick={onDatabase}
      />
    </div>
  );
}

/** A button to another tab, with the tab's icon and name; the icon alone
 * where the toolbar is narrow. */
function OpenTabButton({
  tab,
  besideTabMenu,
  ...props
}: {
  tab: Exclude<TabId, "notebook">;
  besideTabMenu: boolean;
  tooltip: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { label, icon: Icon } = TABS.find((t) => t.id === tab)!;
  return (
    <TooltipButton
      variant="outline"
      className={cn("w-9", besideTabMenu ? "@min-[38rem]:w-28" : "@md:w-28")}
      {...props}
    >
      <Icon />
      <span
        className={cn(
          "sr-only",
          besideTabMenu ? "@min-[38rem]:not-sr-only" : "@md:not-sr-only",
        )}
      >
        {label}
      </span>
    </TooltipButton>
  );
}
