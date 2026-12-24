import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import type { BoardColor } from "@/components/board/board-theme";
import { BoardView } from "@/components/board/BoardView";
import type { ExtraStoneDto, PointDto, StoneDto } from "@/engine/types";
import { svgToCanvas } from "@/lib/image";

/** The stones of a game's moves, Black first, after the stones added
 * outside the moves (numbered 0); with a pass after `passAt` moves, the
 * moves after it change colour and their numbers count it. */
export function stonesOf(
  moves: PointDto[],
  extra: ExtraStoneDto[] = [],
  passAt: number | null = null,
): StoneDto[] {
  return [
    ...extra.map((s) => ({ ...s, moveNumber: 0 })),
    ...moves.map((point, i) => {
      const n = i + (passAt !== null && i >= passAt ? 1 : 0);
      return {
        point,
        player: (n % 2 === 0 ? "black" : "white") as StoneDto["player"],
        moveNumber: n + 1,
      };
    }),
  ];
}

export interface BoardAnimationOptions {
  /** The moves the animation walks. */
  moves: PointDto[];
  /** Stones on the board before the first move. */
  extra?: ExtraStoneDto[];
  /** A pass after this many moves. */
  passAt?: number | null;
  /** The first frame: the position after this many moves. */
  from: number;
  /** The last frame: the position after this many moves. */
  to: number;
  /** How long each frame shows, in milliseconds. */
  frameMs: number;
  /** How long the last frame shows before the animation starts again. */
  lastFrameMs: number;
  showNumbers: boolean;
  boardColor: BoardColor;
  /** The font the board's numbers and coordinates are drawn in. */
  font: string;
  /** The frame's size: this times the board's viewBox. */
  scale?: number;
}

/** No point to play: the board is only drawn. */
const noop = () => {};

/** An animated GIF of the board and its stones, from position `from` to
 * position `to` of `moves`, one move a frame, looping forever. Nothing but
 * the board and the stones is drawn: no overlay, forbidden points or
 * hover. The board's surface is drawn in one colour: the GIF's 256 colours
 * would show its gradient in bands. */
export async function boardAnimation({
  moves,
  extra = [],
  passAt = null,
  from,
  to,
  frameMs,
  lastFrameMs,
  showNumbers,
  boardColor,
  font,
  scale = 1,
}: BoardAnimationOptions): Promise<Blob> {
  if (from < 0 || to > moves.length || from >= to) {
    throw new Error(`no moves from ${from} to ${to}`);
  }
  // The board drawn off screen, one position at a time.
  const container = document.createElement("div");
  const root = createRoot(container);
  const frame = async (ply: number): Promise<ImageData> => {
    const shown = moves.slice(0, ply);
    flushSync(() =>
      root.render(
        <BoardView
          stones={stonesOf(shown, extra, passAt)}
          lastMove={shown.at(-1) ?? null}
          showNumbers={showNumbers}
          boardColor={boardColor}
          flat
          forbiddens={[]}
          line={[]}
          lineFirst="black"
          lineStart={1}
          highlightFirst={false}
          finish={[]}
          marks={[]}
          hoverStone={null}
          focus={null}
          onPlay={noop}
        />,
      ),
    );
    const svg = container.querySelector("svg");
    if (!svg) throw new Error("no board");
    const canvas = await svgToCanvas(svg, scale, font);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2D canvas");
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };

  try {
    // One palette for every frame, from the first and the last: between
    // them they hold every colour the frames show.
    const first = await frame(from);
    const last = await frame(to);
    const sample = new Uint8ClampedArray(first.data.length + last.data.length);
    sample.set(first.data);
    sample.set(last.data, first.data.length);
    const palette = quantize(sample, 256);

    const gif = GIFEncoder();
    for (let ply = from; ply <= to; ply++) {
      const image = ply === from ? first : ply === to ? last : await frame(ply);
      gif.writeFrame(
        applyPalette(image.data, palette),
        image.width,
        image.height,
        {
          // The first frame's palette is the whole animation's.
          palette: ply === from ? palette : undefined,
          delay: ply === to ? lastFrameMs : frameMs,
          repeat: 0,
        },
      );
      // Lets the page breathe between frames.
      await new Promise((resolve) => setTimeout(resolve));
    }
    gif.finish();
    return new Blob([gif.bytes()], { type: "image/gif" });
  } finally {
    root.unmount();
  }
}
