import { formatCount, nodesPerSecond } from "@/engine/types";

/** A search's time, nodes and speed, at the right end of a one-line
 * summary: the same order and units in the Engine and Mate tabs and on the
 * notebook's cards. */
export function SearchStats({
  elapsedMs,
  nodes,
  secondsDigits,
  nodesTitle,
}: {
  elapsedMs: number;
  /** `null` when not known: only the time is shown. */
  nodes: number | null;
  /** Decimals of the seconds. */
  secondsDigits: number;
  /** The nodes' tooltip. */
  nodesTitle?: string;
}) {
  return (
    <span className="ml-auto flex items-center gap-x-3 whitespace-nowrap text-muted-foreground tabular-nums">
      <span>{(elapsedMs / 1000).toFixed(secondsDigits)} s</span>
      {nodes !== null && (
        <>
          <span title={nodesTitle}>{formatCount(nodes)} nodes</span>
          <span>{formatCount(nodesPerSecond(nodes, elapsedMs))} nodes/s</span>
        </>
      )}
    </span>
  );
}
