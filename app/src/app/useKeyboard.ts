import { useEffect } from "react";
import { keyIsTaken, keyMovedFocus } from "@/lib/keyboard";
import type { NavKind } from "@/lib/navigation";

const NAV_KEYS: Partial<Record<string, NavKind>> = {
  ArrowLeft: "undo",
  ArrowRight: "redo",
  Home: "first",
  End: "last",
};

const SIBLING_KEYS: Partial<Record<string, 1 | -1>> = {
  ArrowUp: -1,
  ArrowDown: 1,
};

/** The keys that walk the game: left and right along its line, up and down
 * between the moves played instead of each other. */
export function useKeyboard({
  navigate,
  showSibling,
  closePreview,
}: {
  /** Goes there on the board, or gives false. */
  navigate: (kind: NavKind) => boolean;
  showSibling: (step: 1 | -1) => boolean;
  /** Takes away the game shown over the board; `null` while there is none.
   * Until then the board stays as it is. */
  closePreview: (() => void) | null;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (keyIsTaken(e)) return;
      if (closePreview !== null) {
        if (e.key === "Escape") closePreview();
        return;
      }
      if (keyMovedFocus(e)) return;
      const kind = NAV_KEYS[e.key];
      const step = SIBLING_KEYS[e.key];
      const moved =
        (kind !== undefined && navigate(kind)) ||
        (step !== undefined && showSibling(step));
      if (moved) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, showSibling, closePreview]);
}
