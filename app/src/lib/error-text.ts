/** What went wrong, as a message to show: an `Error`'s message, else the
 * value as text. */
export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
