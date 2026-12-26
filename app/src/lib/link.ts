/**
 * The moves in the fragment of a link such as `#/h8h9h7`, the form Gomocalc
 * uses, as text for `parseRecords`: null when it has none. The moves are in
 * either case, unseparated or separated by commas, which may be
 * percent-encoded. Whatever follows `#/` is given, so that a broken link is
 * reported when it is loaded.
 */
export function linkMoves(hash: string): string | null {
  if (!hash.startsWith("#/")) return null;
  return decode(hash.slice(2)).trim() || null;
}

/** Drops the link's moves from the address: they mean nothing once loaded,
 * and the board soon has others. */
export function clearLink() {
  if (linkMoves(window.location.hash) === null) return;
  history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search,
  );
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
