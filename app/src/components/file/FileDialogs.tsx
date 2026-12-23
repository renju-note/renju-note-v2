import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { RecordDto } from "@/engine/types";
import { countOf } from "@/lib/format";

/** Asks whether another game may take the place of a notebook with unsaved
 * changes. */
export function DiscardChangesDialog({
  open,
  onAnswer,
}: {
  open: boolean;
  onAnswer: (discard: boolean) => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onAnswer(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard the unsaved changes?</AlertDialogTitle>
          <AlertDialogDescription>
            The notebook has changes that are not saved. Loading another game
            discards them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => onAnswer(true)}>
            Discard
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Paste moves, in the Actions menu: a game typed or pasted as text. */
export function PasteMovesDialog({
  open,
  onOpenChange,
  text,
  onChangeText,
  onLoad,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  onChangeText: (text: string) => void;
  /** Resolves to whether the dialog's work is done: a game was loaded, or
   * several were found and are offered to pick from. */
  onLoad: (text: string) => Promise<boolean>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Paste moves</DialogTitle>
          <DialogDescription>
            Moves such as H8,I9,G7,… or h8i9g7…, TSV lines of games, or a
            notebook file's text.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          className="min-h-32"
          value={text}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="H8,I9,G7,… or TSV lines"
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            onClick={() =>
              void onLoad(text).then((done) => done && onOpenChange(false))
            }
          >
            Load
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Opened, pasted or dropped text with several games: one is picked. */
export function PickGameDialog({
  records,
  onPick,
  onCancel,
}: {
  /** Empty while there is nothing to pick. */
  records: RecordDto[];
  onPick: (rec: RecordDto) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={records.length > 0}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pick a game</DialogTitle>
          <DialogDescription>
            {countOf(records.length, "game")} were found.
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {records.map((rec, i) => (
            <Button
              key={i}
              variant="ghost"
              className="justify-start"
              onClick={() => onPick(rec)}
            >
              {rec.label} ({countOf(rec.moves.length, "move")})
            </Button>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
