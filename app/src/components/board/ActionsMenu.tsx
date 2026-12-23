import {
  Camera,
  ClipboardPaste,
  Copy,
  EllipsisVertical,
  Film,
} from "lucide-react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { BUTTON_LABEL, LABELLED_ICON_BUTTON, ToolbarMenu } from "./ToolbarMenu";

export interface ActionsMenuProps {
  /** Copies the moves to the clipboard. */
  onCopyMoves: () => void;
  /** Asks for moves as text. */
  onPasteMoves: () => void;
  /** Saves the board as shown as a PNG. */
  onScreenshot: () => void;
  /** Asks for the moves of an animation of the board and saves it. */
  onSaveAnimation: () => void;
}

export function ActionsMenu({
  onCopyMoves,
  onPasteMoves,
  onScreenshot,
  onSaveAnimation,
}: ActionsMenuProps) {
  return (
    <ToolbarMenu
      align="end"
      tooltip="Actions"
      button={{
        className: LABELLED_ICON_BUTTON,
        "aria-label": "Actions",
        children: (
          <>
            <EllipsisVertical />
            <span className={BUTTON_LABEL}>Actions</span>
          </>
        ),
      }}
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel>Moves</DropdownMenuLabel>
        <DropdownMenuItem onSelect={onCopyMoves}>
          <Copy />
          Copy moves
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onPasteMoves}>
          <ClipboardPaste />
          Paste moves
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Board</DropdownMenuLabel>
        <DropdownMenuItem onSelect={onScreenshot}>
          <Camera />
          Save screenshot
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSaveAnimation}>
          <Film />
          Save animation
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </ToolbarMenu>
  );
}
