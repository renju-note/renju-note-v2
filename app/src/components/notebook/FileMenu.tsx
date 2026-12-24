import { useState } from "react";
import { FileX, FolderOpen, RotateCcw } from "lucide-react";
import { ConfirmContent } from "@/components/common/ConfirmButton";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export interface FileMenuProps {
  /** The game's file, as a path or a name; null for a game from no file. */
  file: string | null;
  /** The notebook has changed since it was opened, saved or reset. */
  changed: boolean;
  canSave: boolean;
  /** Opens a game file. */
  onOpenFile: () => void;
  /** Goes back to the notebook as recorded in its file. */
  onReset: () => void;
  /** Closes the file and clears the moves and all that is noted of them. */
  onClose: () => void;
}

/** The Notebook tab's file menu, an icon at the start of its top row: Open,
 * and, each asking in a dialog first, back to the saved game and Close. */
export function FileMenu({
  file,
  changed,
  canSave,
  onOpenFile,
  onReset,
  onClose,
}: FileMenuProps) {
  const [resetting, setResetting] = useState(false);
  const [closing, setClosing] = useState(false);
  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Notebook file">
                <FolderOpen />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Open, reset or close the notebook</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" side="bottom" className="w-64">
          <DropdownMenuLabel>Notebook</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onSelect={onOpenFile}
              title="Open a notebook or a game record"
            >
              <FolderOpen />
              Open
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={file === null || !changed}
              onSelect={() => setResetting(true)}
              title="Back to the game as saved in its file"
            >
              <RotateCcw />
              Back to the saved game
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={file === null && !canSave}
              onSelect={() => setClosing(true)}
              title={
                file !== null
                  ? "Close the file and clear the board"
                  : "Clear the board"
              }
            >
              <FileX />
              {file !== null ? "Close the file" : "Clear the board"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <ConfirmContent
          label="Reset"
          title="Go back to the saved game?"
          description="The changes since the file was opened or saved are discarded."
          onConfirm={onReset}
        />
      </AlertDialog>
      <AlertDialog open={closing} onOpenChange={setClosing}>
        <ConfirmContent
          label={file !== null ? "Close" : "Clear"}
          title={file !== null ? "Close the file?" : "Clear the board?"}
          description={
            file === null || changed
              ? "The moves and their notes are cleared. What is not saved is lost."
              : "The moves and their notes are cleared. The file stays as it is."
          }
          onConfirm={onClose}
        />
      </AlertDialog>
    </>
  );
}
