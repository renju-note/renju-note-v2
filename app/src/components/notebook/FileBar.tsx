import { Info, Save } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { IconButton } from "@/components/common/TooltipButton";
import { FileMenu, type FileMenuProps } from "@/components/notebook/FileMenu";
import { gameInfoSet, gameSummary } from "@/components/notebook/GameInfo";
import { Input } from "@/components/ui/input";
import type { NotebookGame } from "@/lib/notebook";
import { cn } from "@/lib/utils";

export interface FileBarProps extends FileMenuProps {
  /** Saves the notebook to a file. */
  onSaveFile: () => void;
  /** The game's metadata is shown, in a frame under the row. */
  showInfo: boolean;
  onToggleInfo: (show: boolean) => void;
}

/** The top row of the Notebook tab: the file's menu, the game's file and
 * Save, and at the right the toggle of the game's metadata. */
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
      <FileMenu
        file={file}
        changed={changed}
        canSave={canSave}
        onOpenFile={onOpenFile}
        onReset={onReset}
        onClose={onClose}
      />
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
