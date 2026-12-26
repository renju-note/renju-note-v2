import { useEffect, useRef } from "react";
import { clearLink, linkMoves } from "@/lib/link";

/** Follows a link with moves opened while the app is already on the page:
 * the browser then changes the fragment without loading the page again. The
 * link the app starts from is `useStartup`'s. */
export function useLinks(openMoves: (moves: string) => void) {
  const openRef = useRef(openMoves);
  useEffect(() => {
    openRef.current = openMoves;
  });

  useEffect(() => {
    const onHashChange = () => {
      const moves = linkMoves(window.location.hash);
      if (moves === null) return;
      clearLink();
      openRef.current(moves);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
}
