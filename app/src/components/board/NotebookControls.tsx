import { TooltipButton } from "@/components/common/TooltipButton";
import { TABS, type TabId } from "@/lib/tabs";
import { canStart, startTooltip } from "./EngineControls";

/** The Notebook tab's buttons, to the other tabs: in portrait the only way
 * there, so none is ever disabled. */
export function NotebookControls({
  engineSides,
  onPlaybook,
  onEngine,
  onMate,
  onDatabase,
}: {
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  onPlaybook: () => void;
  /** Goes to the Engine tab and starts the engine there, if it plays a
   * colour. */
  onEngine: () => void;
  /** Goes to the Mate tab and solves the board's position there. */
  onMate: () => void;
  onDatabase: () => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-1">
      <OpenTabButton
        tab="playbook"
        tooltip="Look the position up in the opening book"
        onClick={onPlaybook}
      />
      <OpenTabButton
        tab="engine"
        tooltip={
          canStart(engineSides)
            ? startTooltip(engineSides)
            : "Open the Engine tab"
        }
        onClick={onEngine}
      />
      <OpenTabButton
        tab="mate"
        tooltip="Look for a mate with the Mate tab's settings"
        onClick={onMate}
      />
      <OpenTabButton
        tab="database"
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
  ...props
}: {
  tab: Exclude<TabId, "notebook">;
  tooltip: string;
  onClick: () => void;
}) {
  const { label, icon: Icon } = TABS.find((t) => t.id === tab)!;
  return (
    <TooltipButton
      variant="outline"
      className="w-9 has-[>svg]:px-2 @min-[22rem]:w-21 @min-[22rem]:gap-1 @min-[22rem]:text-xs @min-[22rem]:has-[>svg]:px-1 @lg:w-28 @lg:gap-2 @lg:text-sm"
      {...props}
    >
      <Icon />
      <span className="sr-only @min-[22rem]:not-sr-only">{label}</span>
    </TooltipButton>
  );
}
