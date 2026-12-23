/** The elements that have their own use for the arrows and Escape: text
 * fields, a select (`ui/select.tsx`, closed or open), menus and dialogs. */
const OWN_KEYS = [
  "input",
  "textarea",
  "[role=combobox]",
  "[role=listbox]",
  "[role=menu]",
  "[role=dialog]",
  "[role=alertdialog]",
].join(",");

/** Whether a key pressed is for the element that has the focus, or one of
 * the browser's shortcuts (Alt+← goes back), and not for the board. */
export function keyIsTaken(e: KeyboardEvent): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey) return true;
  return e.target instanceof Element && e.target.closest(OWN_KEYS) !== null;
}

/** Whether an arrow, Home or End went to the next tab, or the next choice
 * among a few, from the one that has the focus. */
export function keyMovedFocus(e: KeyboardEvent): boolean {
  return (
    e.defaultPrevented &&
    e.target instanceof Element &&
    e.target.closest("[role=tab],[role=radio]") !== null
  );
}

/** On the click of a tab or of one choice among a few: gives the focus up
 * after a pointer's click, for the arrows to walk the board again rather
 * than switch to the next one. Reached by the keyboard, it keeps them. */
export function releaseClickFocus(e: React.MouseEvent<HTMLElement>): void {
  // A click made with the keyboard counts none.
  if (e.detail > 0) e.currentTarget.blur();
}
