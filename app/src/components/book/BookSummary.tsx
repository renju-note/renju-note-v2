import type { ReactNode } from "react";
import { BestMove } from "@/components/analysis/BestMove";
import { Stone } from "@/components/common/Stone";
import { type BookPosition, type Opening, REPLIES_SHOWN } from "@/lib/book";
import { countOf } from "@/lib/format";
import { pointToNotation } from "@/lib/points";

/** What the difficulty counts, for the tooltips. */
export const DIFFICULTY_TITLE =
  "How many 50:50 choices in a row the winner has to get right from here, against the hardest replies: reckoned from Rapfi's values, not from games";

/** What the positions count, for the tooltips. */
export const POSITIONS_TITLE =
  "How many positions with a move to know the winner may meet from here";

/** What the book has of the board's position in one line, like the answer in
 * the Mate tab: the winner, the opening and the longest line, then at the
 * right how hard it is. What the numbers mean is in their tooltips. */
export function BookSummary({
  openings,
  position,
}: {
  /** The openings the book has. */
  openings: Opening[];
  position: BookPosition | null;
}) {
  switch (position?.kind) {
    case "start":
      return (
        <Line title="Openings that one side wins when the loser may play anywhere: no swaps, no offered moves">
          <span className="font-medium">
            {countOf(openings.length, "opening")}
          </span>
        </Line>
      );
    case "win": {
      const { move, choice, opening } = position;
      return (
        <Line>
          <Winner opening={opening} verdict={countOf(move.longest, "move")} />
          <BestMove move={pointToNotation(move.point)} />
          <Numbers>
            <Difficulty value={move.difficulty} />
            {choice !== null && (
              <span title="How often a player who takes what looks good to Rapfi at a first look misses the win at this move">
                miss {choice.miss}%
              </span>
            )}
            <span title={POSITIONS_TITLE}>
              {countOf(move.positions, "position")}
            </span>
          </Numbers>
        </Line>
      );
    }
    case "replies": {
      const { moves, far, delays, opening } = position;
      const all = moves.length + far;
      if (all === 0) return <MateLine opening={opening} />;
      const shown = Math.min(moves.length, REPLIES_SHOWN);
      const left = [
        `${moves.length - shown} easier ones and ${far} far from the stones are not listed: play one to see its answer.`,
        delays > 0 &&
          `Not counted: ${countOf(delays, "four")} that only delay${delays === 1 ? "s" : ""} the loss. Play one to see the block.`,
        "Any other reply loses to a mate by fours or threats.",
      ]
        .filter(Boolean)
        .join("\n");
      return (
        <Line>
          <Winner
            opening={opening}
            verdict={countOf(position.longest, "move")}
          />
          <Numbers>
            <Difficulty value={position.difficulty} />
            <span title={left}>
              {shown} of {all} replies
            </span>
          </Numbers>
        </Line>
      );
    }
    case "mate":
      return <MateLine opening={position.opening} />;
    default:
      return (
        <Line
          title={`The book has the winning lines of ${openings
            .map((o) => `${o.japanese} ${o.name}`)
            .join(", ")}`}
        >
          <span className="text-muted-foreground">Not in the book</span>
        </Line>
      );
  }
}

function MateLine({ opening }: { opening: Opening }) {
  return (
    <Line title="A mate by fours or threats, whatever the reply: the Mate tab finds it. A four may have to be blocked first.">
      <Winner opening={opening} verdict="mate" />
    </Line>
  );
}

function Line({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 pl-2 text-sm"
      title={title}
    >
      {children}
    </div>
  );
}

/** The winner's stone, the opening, and how the win goes. */
function Winner({ opening, verdict }: { opening: Opening; verdict: string }) {
  const side = opening.winner === "black" ? "Black" : "White";
  return (
    <span
      className="flex items-center gap-1 font-medium"
      title={`${opening.id}, ${side} wins`}
    >
      <Stone color={opening.winner} />
      <span className="sr-only">{side} wins</span>
      {opening.japanese} {opening.name}
      <span className="text-green-600 dark:text-green-400">{verdict}</span>
    </span>
  );
}

function Numbers({ children }: { children: ReactNode }) {
  return (
    <span className="ml-auto flex items-center gap-x-3 whitespace-nowrap text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}

function Difficulty({ value }: { value: number | null }) {
  if (value === null) return null;
  return <span title={DIFFICULTY_TITLE}>difficulty {value.toFixed(1)}</span>;
}
