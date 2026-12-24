import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, SkipBack, SkipForward } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { IconButton } from "@/components/common/TooltipButton";
import type { NavKind } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export interface BoardControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  /** The arrows walk a mate from its start, and are purple. */
  walksMate: boolean;
  onNavigate: (kind: NavKind) => void;
  /** The menus at the ends of the upper row. */
  options: ReactNode;
  actions: ReactNode;
  /** The line of a game shown on the board in place of the game's position:
   * it takes the upper row, and of the lower one only `main` is left. */
  preview: ReactNode;
  /** At the start of the lower row: in portrait, the way back to the
   * Notebook tab. */
  back: ReactNode;
  /** The tab's main buttons, in the middle of the lower row. */
  main: ReactNode;
  /** The tab's other controls, at the end of the lower row. */
  side: ReactNode;
}

/** The toolbar under the board: the arrows between the menus and, under
 * them, the controls of the tab shown. The middles of both rows align with
 * the board's center. */
export function BoardControls({
  canUndo,
  canRedo,
  walksMate,
  onNavigate,
  options,
  actions,
  preview,
  back,
  main,
  side,
}: BoardControlsProps) {
  const arrow = (
    kind: NavKind,
    tooltip: string,
    icon: ReactNode,
    enabled: boolean,
  ) => (
    <IconButton
      tooltip={tooltip}
      disabled={!enabled}
      className={cn(walksMate && enabled && PURPLE_BUTTON_CLASS)}
      onClick={() => onNavigate(kind)}
    >
      {icon}
    </IconButton>
  );
  const first = walksMate ? "Back to the mate's start" : "First move";
  const last = walksMate ? "The mate's end" : "Last move";
  const locked = Boolean(preview);

  return (
    <div className="@container flex w-full flex-col gap-2">
      {preview || (
        <div className="grid grid-cols-2 items-center gap-1">
          <div className="flex items-center justify-end gap-1">
            <div className="mr-auto">{options}</div>
            {arrow("first", first, <SkipBack />, canUndo)}
            {arrow("undo", "Undo", <ChevronLeft />, canUndo)}
          </div>
          <div className="flex items-center gap-1">
            {arrow("redo", "Redo", <ChevronRight />, canRedo)}
            {arrow("last", last, <SkipForward />, canRedo)}
            <div className="ml-auto">{actions}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <div
          className={cn("flex min-w-0 items-center", locked && "invisible")}
          inert={locked}
        >
          {back}
        </div>
        {main}
        <div
          className={cn(
            "flex min-w-0 items-center justify-end",
            locked && "invisible",
          )}
          inert={locked}
        >
          <div className="min-w-0">{side}</div>
        </div>
      </div>
    </div>
  );
}
