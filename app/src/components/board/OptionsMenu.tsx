import { Eye, GitBranch, Hash, PanelLeft, PanelRight, X } from "lucide-react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { BOARD_COLORS, type BoardColor } from "./board-theme";
import {
  BUTTON_LABEL,
  LABELLED_ICON_BUTTON,
  MenuChoice,
  ToolbarMenu,
} from "./ToolbarMenu";

/** Where the board and its controls stand in landscape: the tabs take the
 * other half. */
export type BoardSide = "left" | "right";

/** How the board is shown. */
export interface DisplayOptions {
  numbers: boolean;
  forbiddens: boolean;
  /** On the Notebook tab, the moves that follow the board's position. */
  variations: boolean;
  boardColor: BoardColor;
  boardSide: BoardSide;
}

export const DEFAULT_DISPLAY_OPTIONS: DisplayOptions = {
  numbers: true,
  forbiddens: true,
  variations: true,
  boardColor: "kaya",
  boardSide: "left",
};

const SIDES = [
  { id: "left", label: "Board on the left", icon: <PanelLeft /> },
  { id: "right", label: "Board on the right", icon: <PanelRight /> },
] as const;

/** What can be shown on the board or not. */
const SHOWN = [
  { key: "numbers", label: "Move numbers", icon: Hash },
  { key: "forbiddens", label: "Forbidden points", icon: X },
  { key: "variations", label: "Variations", icon: GitBranch },
] as const;

const COLORS = BOARD_COLORS.map(({ id, label, surface }) => ({
  id,
  label,
  icon: (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 rounded-full border border-foreground/20"
      style={{
        background: `linear-gradient(135deg, ${surface[0]}, ${surface[2]})`,
      }}
    />
  ),
}));

export function OptionsMenu({
  options,
  onChange,
  offersSide,
}: {
  options: DisplayOptions;
  onChange: (options: DisplayOptions) => void;
  /** Whether the board's side can be chosen: not in portrait, where the
   * board stands above the tabs. */
  offersSide: boolean;
}) {
  const set = (patch: Partial<DisplayOptions>) =>
    onChange({ ...options, ...patch });
  return (
    <ToolbarMenu
      align="start"
      tooltip="Display options"
      button={{
        className: LABELLED_ICON_BUTTON,
        "aria-label": "Display options",
        children: (
          <>
            <Eye />
            <span className={BUTTON_LABEL}>Options</span>
          </>
        ),
      }}
    >
      {offersSide && (
        <>
          <MenuChoice
            label="Layout"
            items={SIDES}
            value={options.boardSide}
            onSelect={(boardSide) => set({ boardSide })}
          />
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuGroup>
        <DropdownMenuLabel>Display options</DropdownMenuLabel>
        {SHOWN.map(({ key, label, icon: Icon }) => (
          <DropdownMenuCheckboxItem
            key={key}
            checked={options[key]}
            onCheckedChange={(shown) => set({ [key]: shown })}
          >
            <Icon />
            {label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <MenuChoice
        label="Board colour"
        items={COLORS}
        value={options.boardColor}
        onSelect={(boardColor) => set({ boardColor })}
      />
    </ToolbarMenu>
  );
}
