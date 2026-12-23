import { useState, type RefObject } from "react";
import { toast } from "sonner";
import type { DisplayOptions } from "@/components/board/OptionsMenu";
import {
  ANIMATION_LAST_FRAME_HOLD,
  type AnimationRequest,
  type AnimationSource,
} from "@/components/file/AnimationDialog";
import type { EngineClient } from "@/engine/client";
import type { PointDto } from "@/engine/types";
import { boardAnimation } from "@/lib/board-animation";
import { errorText } from "@/lib/error-text";
import { downloadBlob, svgToPng } from "@/lib/image";

/** The board taken out of the app: its moves as text, itself as an image. */
export function useBoardExport(
  client: EngineClient,
  /** Wraps the board's SVG. */
  boardRef: RefObject<HTMLDivElement | null>,
  { numbers, boardColor }: DisplayOptions,
) {
  /** The moves Save animation offers, while its dialog is open. */
  const [animation, setAnimation] = useState<AnimationSource | null>(null);

  const boardSvg = () => boardRef.current?.querySelector("svg") ?? null;

  /** Saves `image` where the system's save dialog says, or as a download,
   * and gives its file: `null` when cancelled. */
  const saveImage = async (image: Blob, name: string) => {
    if (client.saveImage) return client.saveImage(image, name);
    downloadBlob(image, name);
    return name;
  };

  const copyMoves = async (moves: PointDto[]) => {
    try {
      await navigator.clipboard.writeText(await client.formatMoves(moves));
      toast.success("Copied the moves");
    } catch (err) {
      toast.error("Could not copy the moves", { description: errorText(err) });
    }
  };

  /** Saves the board as shown, overlay and all, as a PNG. */
  const saveScreenshot = async () => {
    const svg = boardSvg();
    if (!svg) return;
    try {
      const path = await saveImage(await svgToPng(svg), "renju-board.png");
      if (path !== null) {
        toast.success("Saved the screenshot", { description: path });
      }
    } catch (err) {
      toast.error("Could not save the screenshot", {
        description: errorText(err),
      });
    }
  };

  /** Saves the board and its stones from one position to another as an
   * animated GIF, in the board's colour and with its numbers as shown. */
  const saveAnimation = async (request: AnimationRequest) => {
    const { moves, from, to, frameMs } = request;
    const svg = boardSvg();
    try {
      const gif = await boardAnimation({
        moves,
        extra: animation?.extra,
        passAt: animation?.passAt,
        from,
        to,
        frameMs,
        lastFrameMs: frameMs * ANIMATION_LAST_FRAME_HOLD,
        showNumbers: numbers,
        boardColor,
        font: svg ? getComputedStyle(svg).fontFamily : "sans-serif",
      });
      const path = await saveImage(gif, "renju-board.gif");
      if (path !== null) {
        setAnimation(null);
        toast.success("Saved the animation", { description: path });
      }
    } catch (err) {
      toast.error("Could not save the animation", {
        description: errorText(err),
      });
    }
  };

  return { copyMoves, saveScreenshot, animation, setAnimation, saveAnimation };
}
