import { Button } from "@/components/ui/button";
import { TableCell } from "@/components/ui/table";

/** "Shotaro Tanaka" as "S. Tanaka": the first name by its initial. */
function shortName(name: string): string {
  const space = name.indexOf(" ");
  if (space <= 0) return name;
  const first = [...name.slice(0, space)][0];
  return `${first}. ${name.slice(space + 1).trim()}`;
}

/** The width of a player's name: a longer one is cut short. */
const NAME_CELL = "max-w-36 truncate @max-lg:max-w-20";

/** A text, and a shorter one where the panel is narrow. */
export function Shortened({ text, short }: { text: string; short: string }) {
  return (
    <>
      <span className="@max-lg:hidden">{text}</span>
      <span className="hidden @max-lg:inline">{short}</span>
    </>
  );
}

/** A player's name; where the panel is narrow, the first name by its
 * initial. */
export function PlayerCell({ name }: { name: string }) {
  return (
    <TableCell className={NAME_CELL} title={name}>
      <Shortened text={name} short={shortName(name)} />
    </TableCell>
  );
}

/** The button under a table that reads its next page. */
export function MoreButton({
  left,
  onClick,
}: {
  /** How many rows are still to be read: none leaves the button out. */
  left: number;
  onClick: () => void;
}) {
  if (left <= 0) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      className="self-center"
      onClick={onClick}
    >
      More ({left.toLocaleString()} left)
    </Button>
  );
}
