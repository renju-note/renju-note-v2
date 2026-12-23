/** `n` things, such as `1 move` and `1,234 moves`: `noun` is the singular,
 * whose plural takes an s. */
export function countOf(n: number, noun: string): string {
  return `${n.toLocaleString()} ${n === 1 ? noun : `${noun}s`}`;
}
