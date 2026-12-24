import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import { Toaster } from "@/components/ui/sonner";

/** How far above the board's bottom edge toasts sit. */
const TOAST_INSET = 16;

/** Where the board is in the viewport. */
interface BoardBox {
  centerX: number;
  bottomGap: number;
}

function useBoardBox(
  boardRef: RefObject<HTMLDivElement | null>,
): BoardBox | null {
  const [box, setBox] = useState<BoardBox | null>(null);
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const rect = board.getBoundingClientRect();
      setBox({
        centerX: rect.left + rect.width / 2,
        bottomGap: window.innerHeight - rect.bottom,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    window.addEventListener("resize", measure);
    // A scrolled container (or page) may move the board.
    window.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [boardRef]);
  return box;
}

/** The toasts, over the board just above its bottom edge; on screens wider
 * than Sonner's mobile layout, centered on the board rather than the window
 * (in that layout the board spans the window). */
export function BoardToaster({
  boardRef,
}: {
  boardRef: RefObject<HTMLDivElement | null>;
}) {
  const box = useBoardBox(boardRef);
  const offset = box ? { bottom: box.bottomGap + TOAST_INSET } : undefined;
  return (
    <Toaster
      position="bottom-center"
      className="min-[601px]:left-(--board-center)!"
      offset={offset}
      mobileOffset={offset}
      style={
        box
          ? ({ "--board-center": `${box.centerX}px` } as CSSProperties)
          : undefined
      }
    />
  );
}
