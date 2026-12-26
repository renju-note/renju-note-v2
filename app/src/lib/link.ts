/**
 * The moves in the fragment of a link, as text for `parseRecords`: null when
 * it has none. There are two kinds of link:
 *
 * - `#/h8h9h7`, the form Gomocalc uses: the moves in either case, unseparated
 *   or separated by commas, which may be percent-encoded. Whatever follows
 *   `#/` is given, so that a broken link is reported when it is loaded.
 * - `#g:H8I9J10,c:2`, by Renju Note v1, which kept the board in the fragment
 *   as comma-separated `key:value` fields: `g` the game's moves
 *   (unseparated), `c` the move shown, `b`/`w` stones put freely, `p`/`l`
 *   markers. Only the game's moves are taken; the rest has no counterpart
 *   here.
 */
export function linkMoves(hash: string): string | null {
  if (hash.startsWith("#/")) return decode(hash.slice(2)).trim() || null;
  const fields = hash.replace(/^#/, "").split(",");
  const game = fields.find((f) => f.startsWith("g:"))?.slice(2) ?? "";
  return /^([a-oA-O][0-9]{1,2})+$/.test(game) ? game : null;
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
