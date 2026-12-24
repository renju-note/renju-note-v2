import { FileX, FolderOpen, Info, RotateCcw, Save } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { ConfirmButton } from "@/components/common/ConfirmButton";
import { IconButton } from "@/components/common/TooltipButton";
import { gameInfoSet, gameSummary } from "@/components/notebook/GameInfo";
import { Input } from "@/components/ui/input";
import type { NotebookGame } from "@/lib/notebook";
import { cn } from "@/lib/utils";

export interface FileBarProps {
  /** The game's file, as a path or a name; null for a game from no file. */
  file: string | null;
  /** The notebook has changed since it was opened, saved or reset. */
  changed: boolean;
  canSave: boolean;
  /** Closes the file and clears the moves and all that is noted of them. */
  onClose: () => void;
  /** Goes back to the notebook as recorded in its file. */
  onReset: () => void;
  /** Opens a game file. */
  onOpenFile: () => void;
  /** Saves the notebook to a file. */
  onSaveFile: () => void;
  /** The game's metadata is shown, in a frame under the row. */
  showInfo: boolean;
  onToggleInfo: (show: boolean) => void;
}

/** The top row of the Notebook tab: the game's file, what can be done with
 * it, and at the right the toggle of the game's metadata. */
export function FileBar({
  file,
  changed,
  canSave,
  onClose,
  onReset,
  onOpenFile,
  onSaveFile,
  showInfo,
  onToggleInfo,
  game,
}: FileBarProps & { game: NotebookGame }) {
  const summary = gameSummary(game);
  return (
    <div className="flex items-center gap-1.5">
      <ConfirmButton
        icon={<FileX />}
        label={file !== null ? "Close" : "Clear"}
        tooltip={
          file !== null
            ? "Close the file and clear the board"
            : "Clear the board"
        }
        title={file !== null ? "Close the file?" : "Clear the board?"}
        description={
          file === null || changed
            ? "The moves and their notes are cleared. What is not saved is lost."
            : "The moves and their notes are cleared. The file stays as it is."
        }
        disabled={file === null && !canSave}
        onConfirm={onClose}
      />
      <IconButton
        tooltip="Open a notebook or a game record"
        label="Open"
        onClick={onOpenFile}
      >
        <FolderOpen />
      </IconButton>
      <Input
        readOnly
        value={file ?? ""}
        placeholder="No file"
        title={file ?? undefined}
        aria-label="The game's file"
        // Focused, a thicker border as the Database tab's search box: a
        // ring would be cut off at the tab's edge. The padding gives way.
        className="min-w-0 flex-1 text-muted-foreground focus-visible:border-2 focus-visible:px-[11px] focus-visible:py-[3px] focus-visible:ring-0"
      />
      <IconButton
        tooltip={
          file === null ? "Save the notebook to a file" : "Save the notebook"
        }
        label="Save"
        disabled={!canSave}
        onClick={onSaveFile}
      >
        <Save />
      </IconButton>
      <ConfirmButton
        icon={<RotateCcw />}
        label="Reset"
        tooltip="Back to the game as saved in its file"
        title="Go back to the saved game?"
        description="The changes since the file was opened or saved are discarded."
        disabled={file === null || !changed}
        onConfirm={onReset}
      />
      <IconButton
        tooltip={
          showInfo ? "Hide the game information" : summary || "Game information"
        }
        label={showInfo ? "Hide the game information" : "Game information"}
        aria-expanded={showInfo}
        // Purple while some of it is filled in, shown or not.
        className={cn(gameInfoSet(game) && PURPLE_BUTTON_CLASS)}
        onClick={() => onToggleInfo(!showInfo)}
      >
        <Info />
      </IconButton>
    </div>
  );
}
