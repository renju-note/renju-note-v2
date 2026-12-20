import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { BoardView, type BoardColor } from "@/components/board/BoardView";
import type { PointDto, StoneDto } from "@/engine/types";
import { svgToCanvas } from "@/lib/image";

/** The stones of a game's moves, Black first. */
export function stonesOf(moves: PointDto[]): StoneDto[] {
  return moves.map((point, i) => ({
    point,
    player: i % 2 === 0 ? "black" : "white",
    moveNumber: i + 1,
  }));
}

export interface BoardAnimationOptions {
  /** The moves the animation walks. */
  moves: PointDto[];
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

/** The frames' WebP quality (0 to 100). */
const QUALITY = 90;

/** Sets how long the last frame of an animated WebP shows, in place:
 * wasm-webp gives it the duration of the frame before it, whatever it was
 * asked for. */
function setLastFrameDuration(webp: Uint8Array, ms: number): void {
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  const tag = (at: number) =>
    String.fromCharCode(...webp.subarray(at, at + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") throw new Error("not a WebP");
  let last = -1;
  // The chunks after the RIFF header: a tag, a size and the (even-padded)
  // payload each.
  for (let at = 12; at + 8 <= webp.length; ) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === "ANMF") last = at + 8;
    at += 8 + size + (size & 1);
  }
  if (last < 0) throw new Error("no frames");
  // ANMF: X, Y, width - 1 and height - 1 (24 bits each), then the
  // duration (24 bits, little-endian).
  const duration = Math.min(ms, 0xffffff);
  webp[last + 12] = duration & 0xff;
  webp[last + 13] = (duration >> 8) & 0xff;
  webp[last + 14] = (duration >> 16) & 0xff;
}

/** No point to play: the board is only drawn. */
const noop = () => {};

/** An animated WebP of the board and its stones, from position `from` to
 * position `to` of `moves`, one move a frame, looping forever. Nothing but
 * the board and the stones is drawn: no overlay, forbidden points or
 * hover. */
export async function boardAnimation({
  moves,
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
  // libwebp, compiled to WebAssembly: loaded only when an animation is made.
  const { encodeAnimation } = await import("wasm-webp");

  // The board drawn off screen, one position at a time.
  const container = document.createElement("div");
  const root = createRoot(container);
  const frames: { data: Uint8Array; duration: number }[] = [];
  let width = 0;
  let height = 0;
  try {
    for (let ply = from; ply <= to; ply++) {
      const shown = moves.slice(0, ply);
      flushSync(() =>
        root.render(
          <BoardView
            stones={stonesOf(shown)}
            lastMove={shown.at(-1) ?? null}
            showNumbers={showNumbers}
            boardColor={boardColor}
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
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      width = image.width;
      height = image.height;
      frames.push({
        data: new Uint8Array(image.data.buffer),
        duration: ply === to ? lastFrameMs : frameMs,
      });
    }
  } finally {
    root.unmount();
  }

  // The frames are RGBA (wasm-webp takes RGB without alpha): the board is
  // opaque, but the encoder's frames after the first are only what changed,
  // over transparency.
  const webp = await encodeAnimation(
    width,
    height,
    true,
    frames.map((f) => ({ ...f, config: { lossless: 0, quality: QUALITY } })),
  );
  if (!webp) throw new Error("could not encode the animation");
  const bytes = new Uint8Array(webp);
  setLastFrameDuration(bytes, lastFrameMs);
  return new Blob([bytes], { type: "image/webp" });
}
