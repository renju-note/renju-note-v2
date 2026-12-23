import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** An icon button whose action discards something: it asks in a dialog
 * first. */
export function ConfirmButton({
  icon,
  label,
  name = label,
  tooltip,
  title,
  description,
  disabled,
  onConfirm,
}: {
  icon: ReactNode;
  /** Names the dialog's button that goes ahead. */
  label: string;
  /** Names the button itself, if by more than `label`. */
  name?: string;
  tooltip: string;
  /** The dialog's question, and what happens on yes. */
  title: string;
  description: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const button = (
    <Button variant="outline" size="icon" aria-label={name} disabled={disabled}>
      {icon}
    </Button>
  );
  return (
    <AlertDialog>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span keeps the tooltip while the button is disabled. */}
          <span className="flex">
            <AlertDialogTrigger asChild>{button}</AlertDialogTrigger>
          </span>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
      <ConfirmContent
        label={label}
        title={title}
        description={description}
        onConfirm={onConfirm}
      />
    </AlertDialog>
  );
}

/** The dialog that asks, within an `AlertDialog`. */
export function ConfirmContent({
  label,
  title,
  description,
  onConfirm,
}: {
  /** Names the button that goes ahead. */
  label: string;
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>{label}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
