/** Whether the pointer can hover: a finger cannot, and what its tap showed
 * would stay until the next one. By event rather than by device, so that a
 * mouse still hovers on a device that also has a touch screen. */
export function canHover(e: { pointerType: string }): boolean {
  return e.pointerType !== "touch";
}
