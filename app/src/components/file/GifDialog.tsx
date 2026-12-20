import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { pointToNotation, type PointDto } from "@/engine/types";

/** The moves an animation can be made of. */
export interface GifSources {
  /** The game's moves, all of them. */
  game: PointDto[];
  /** In Mate mode, the game's moves up to the mate line's base and the
   * mate line after them. */
  mate: { moves: PointDto[]; base: number } | null;
}

export interface GifRequest {
  moves: PointDto[];
  from: number;
  to: number;
  frameMs: number;
}

type SourceId = "game" | "mate";

/** How long the last position stays, in frames, before the animation
 * starts again. */
export const GIF_LAST_FRAME_HOLD = 3;

const DEFAULT_FRAME_SEC = 1;
const MIN_FRAME_SEC = 0.1;
const MAX_FRAME_SEC = 10;

/** A whole number in `[min, max]`, or `null`. */
function parsePly(text: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

/** The position after `ply` moves, in words: its last move. */
function plyText(moves: PointDto[], ply: number | null): string {
  if (ply === null) return "";
  if (ply === 0) return "Empty board";
  const p = moves[ply - 1];
  return p ? `${ply}. ${pointToNotation(p)}` : "";
}

/** Save GIF animation, in the Actions menu: the board and its stones from
 * one position of the moves shown to another. `sources` null keeps the
 * dialog closed. */
export function GifDialog({
  sources,
  onClose,
  onSave,
}: {
  sources: GifSources | null;
  onClose: () => void;
  /** Resolves once the animation is saved, or failed to be. */
  onSave: (request: GifRequest) => Promise<void>;
}) {
  const [source, setSource] = useState<SourceId>("game");
  const [fromText, setFromText] = useState("0");
  const [toText, setToText] = useState("0");
  const [frameText, setFrameText] = useState(String(DEFAULT_FRAME_SEC));
  const [saving, setSaving] = useState(false);

  /** A source's whole range: the game from the empty board, the mate line
   * from its base. */
  const selectSource = (id: SourceId, s: GifSources) => {
    setSource(id);
    if (id === "mate" && s.mate) {
      setFromText(String(s.mate.base));
      setToText(String(s.mate.moves.length));
    } else {
      setFromText("0");
      setToText(String(s.game.length));
    }
  };

  // On opening: the mate line when there is one, else the game.
  useEffect(() => {
    if (sources) selectSource(sources.mate ? "mate" : "game", sources);
  }, [sources]);

  const moves =
    sources === null
      ? []
      : source === "mate" && sources.mate
        ? sources.mate.moves
        : sources.game;
  const from = parsePly(fromText, 0, moves.length);
  const to = parsePly(toText, 0, moves.length);
  const frameSec = Number(frameText);
  const frameValid =
    frameText.trim() !== "" &&
    Number.isFinite(frameSec) &&
    frameSec >= MIN_FRAME_SEC &&
    frameSec <= MAX_FRAME_SEC;
  const problem =
    moves.length === 0
      ? "There are no moves to animate."
      : from === null || to === null
        ? `Positions go from 0 (the empty board) to ${moves.length}.`
        : from >= to
          ? "The last position must come after the first."
          : !frameValid
            ? `A move shows for ${MIN_FRAME_SEC} to ${MAX_FRAME_SEC} seconds.`
            : null;

  const save = async () => {
    if (from === null || to === null || from >= to) return;
    if (!frameValid || saving) return;
    setSaving(true);
    try {
      await onSave({
        moves,
        from,
        to,
        frameMs: Math.round(frameSec * 1000),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={sources !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save GIF animation</DialogTitle>
          <DialogDescription>
            The board and its stones, a move at a time, without the overlay.
            The last position stays {GIF_LAST_FRAME_HOLD} times as long
            before the animation starts again.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {sources?.mate && (
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Moves</span>
              <Segmented
                aria-label="Moves of the animation"
                className="w-fit"
                items={[
                  { value: "game", label: "Game" },
                  { value: "mate", label: "Game and mate line" },
                ]}
                value={source}
                onValueChange={(id) => selectSource(id, sources)}
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5">
              <span className="text-sm font-medium">From position</span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={moves.length}
                step={1}
                value={fromText}
                aria-invalid={from === null || (to !== null && from >= to)}
                onChange={(e) => setFromText(e.target.value)}
              />
              <span className="h-4 text-xs text-muted-foreground">
                {plyText(moves, from)}
              </span>
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium">To position</span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={moves.length}
                step={1}
                value={toText}
                aria-invalid={to === null || (from !== null && from >= to)}
                onChange={(e) => setToText(e.target.value)}
              />
              <span className="h-4 text-xs text-muted-foreground">
                {plyText(moves, to)}
              </span>
            </label>
          </div>
          <label className="grid gap-1.5">
            <span className="text-sm font-medium">Seconds per move</span>
            <Input
              type="number"
              inputMode="decimal"
              className="w-32"
              min={MIN_FRAME_SEC}
              max={MAX_FRAME_SEC}
              step={0.1}
              value={frameText}
              aria-invalid={!frameValid}
              onChange={(e) => setFrameText(e.target.value)}
            />
          </label>
          <p className="h-5 text-sm text-destructive">{problem ?? ""}</p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={problem !== null || saving}>
              {saving ? "Saving…" : "Save GIF"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
