import { useId, type ReactNode } from "react";
import { CommentInput } from "@/components/notebook/CommentInput";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
} from "@/components/ui/trace";
import type { NotebookGame } from "@/lib/notebook";
import { colorName } from "@/lib/points";

type Result = NonNullable<NotebookGame["result"]>;

const RESULTS: { value: Result; label: string; hint: string }[] = [
  { value: "black", label: "1–0", hint: "Black won" },
  { value: "draw", label: "½–½", hint: "Draw" },
  { value: "white", label: "0–1", hint: "White won" },
  { value: "unknown", label: "?", hint: "Unknown" },
];

/** The texts after the result. */
const TEXTS = [
  { key: "tournament", label: "Tournament" },
  { key: "round", label: "Round" },
  { key: "rule", label: "Rule" },
  { key: "opening", label: "Opening" },
] as const;

/** The game in one line: its players and result, and its tournament. */
function summary(game: NotebookGame): string {
  const players =
    game.black || game.white
      ? `${game.black?.name ?? "?"} vs ${game.white?.name ?? "?"}`
      : null;
  const result =
    game.result && game.result !== "unknown"
      ? RESULTS.find((r) => r.value === game.result)?.label
      : null;
  return [players, result, game.tournament, game.date]
    .filter(Boolean)
    .join(" · ");
}

/** The game's metadata: one line, opened to edit it. */
export function GameInfo({
  game,
  onChange,
  open,
  onOpenChange,
}: {
  game: NotebookGame;
  onChange: (game: NotebookGame) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const setPlayer = (color: "black" | "white", name: string) =>
    onChange({
      ...game,
      [color]: name === "" ? undefined : { ...game[color], name },
    });
  const textField = (
    key: "date" | (typeof TEXTS)[number]["key"],
    label: string,
  ) => (
    <Field key={key} label={label}>
      {(id) => (
        <Input
          id={id}
          className="text-foreground"
          value={game[key] ?? ""}
          onChange={(e) =>
            onChange({ ...game, [key]: e.target.value || undefined })
          }
        />
      )}
    </Field>
  );
  return (
    <TraceCollapsible
      open={open}
      onOpenChange={onOpenChange}
      className="rounded-md border p-3"
    >
      {/* On touch, as tall as the frame. */}
      <TraceCollapsibleTrigger className="w-full pointer-coarse:-my-2 pointer-coarse:py-2">
        <span className="min-w-0 flex-1 truncate text-sm">
          {summary(game) || "Game information"}
        </span>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="@container ml-0 border-l-0 px-0">
        {/* Room for the inputs' focus rings, which the fold clips. */}
        <div className="grid grid-cols-2 gap-2 p-1">
          {(["black", "white"] as const).map((color) => (
            <Field key={color} label={colorName(color)}>
              {(id) => (
                <Input
                  id={id}
                  className="text-foreground"
                  value={game[color]?.name ?? ""}
                  onChange={(e) => setPlayer(color, e.target.value)}
                />
              )}
            </Field>
          ))}
          {textField("date", "Date")}
          <div className="flex flex-col gap-1 text-xs">
            Result
            <Segmented
              aria-label="Result"
              className="self-start @max-xs:[&_[role=radio]]:px-1"
              items={RESULTS}
              value={game.result ?? "unknown"}
              onValueChange={(result) => onChange({ ...game, result })}
            />
          </div>
          {TEXTS.map(({ key, label }) => textField(key, label))}
          <div className="col-span-2">
            <Field label="Note">
              {(id) => (
                <CommentInput
                  id={id}
                  value={game.note ?? ""}
                  onChange={(e) =>
                    onChange({ ...game, note: e.target.value || undefined })
                  }
                />
              )}
            </Field>
          </div>
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs">
        {label}
      </label>
      {children(id)}
    </div>
  );
}
