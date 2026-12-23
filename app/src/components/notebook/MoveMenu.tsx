import { useState } from "react";
import { GitMerge, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/notebook/ActionMenu";
import { ConfirmContent } from "@/components/notebook/ConfirmButton";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

/** What can be done with a move of the notebook. */
export function MoveMenu({
  onSetMainLine,
  asksToDelete,
  onDelete,
}: {
  /** Not given for a move of the main line. */
  onSetMainLine?: () => void;
  /** Whether deleting the move is to be confirmed first. */
  asksToDelete: () => boolean;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <ActionMenu label="Move actions" variant="outline">
        {onSetMainLine && (
          <DropdownMenuItem onSelect={onSetMainLine}>
            <GitMerge />
            Make main line
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          variant="destructive"
          title="Delete this move and those after it"
          onSelect={() => (asksToDelete() ? setConfirming(true) : onDelete())}
        >
          <Trash2 />
          Delete this move...
        </DropdownMenuItem>
      </ActionMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <ConfirmContent
          label="Delete"
          title="Delete the moves from here?"
          description="This move, every move and variation after it, and their comments, engine results and mates are deleted."
          onConfirm={onDelete}
        />
      </AlertDialog>
    </>
  );
}
