import { ListOrdered, Shield, Sword, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { IconToggle, TooltipButton } from "@/components/common/TooltipButton";
import type { PointDto } from "@/engine/types";
import type { BookPosition } from "@/lib/book";
import { pointToNotation } from "@/lib/points";

interface BookControlsProps {
  /** What the book has of the board's position. */
  position: BookPosition | null;
  /** How many of the board's moves lead to the last position that the book
   * has; `null` until it is read. */
  lastPly: number | null;
  onPlay: (move: PointDto) => void;
  /** Goes back to the position after that many of the board's moves. */
  onBack: (ply: number) => void;
}

/** The Playbook tab's main button, the next step along the book: the winner's
 * move, the hardest reply to it, or the way back once off the book. Where
 * there is no such step, a few words say why. */
export function BookControls({
  position,
  lastPly,
  onPlay,
  onBack,
}: BookControlsProps) {
  if (lastPly === null) return <Note />;
  switch (position?.kind) {
    case "start":
      return <Note>Choose an opening</Note>;
    case "win": {
      const { point } = position.move;
      return (
        <StepButton
          icon={<Sword />}
          label="Winning"
          tooltip={`Play the winning move: ${pointToNotation(point)}`}
          onClick={() => onPlay(point)}
        />
      );
    }
    case "replies": {
      const { hardest } = position;
      if (hardest === null) {
        return (
          <Note title="Every reply from here loses to a mate by fours or threats, some after a four to block: the Mate tab finds it">
            End of the line
          </Note>
        );
      }
      return (
        <StepButton
          icon={<Shield />}
          label="Hardest"
          tooltip={`Play the hardest reply: ${pointToNotation(hardest)}`}
          onClick={() => onPlay(hardest)}
        />
      );
    }
    default:
      return (
        <StepButton
          icon={<Undo2 />}
          label="Rejoin"
          tooltip={
            lastPly === 0
              ? "Go back to the empty board"
              : `Go back to the last position in the book, move ${lastPly}`
          }
          onClick={() => onBack(lastPly)}
        />
      );
  }
}

/** All of one width, one in another's place. */
function StepButton({
  icon,
  label,
  tooltip,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  tooltip: string;
  onClick: () => void;
}) {
  return (
    <TooltipButton
      tooltip={tooltip}
      variant="outline"
      className="w-28 max-sm:w-24"
      onClick={onClick}
    >
      {icon}
      {label}
    </TooltipButton>
  );
}

/** Words in a button's place. */
function Note({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <span
      className="flex h-9 items-center justify-center text-sm whitespace-nowrap text-muted-foreground"
      title={title}
    >
      {children}
    </span>
  );
}

/** Whether the book's moves are on the board. */
export function BookMovesToggle({
  shown,
  onChange,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
}) {
  return (
    <IconToggle
      label="Book moves overlay"
      tooltip={shown ? "Book moves overlay: on" : "Book moves overlay: off"}
      pressed={shown}
      onPressedChange={onChange}
    >
      <ListOrdered />
    </IconToggle>
  );
}
