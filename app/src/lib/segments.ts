import type { PlayerDto, PointDto, StoneDto } from "@/engine/types";
import { LINE_DIRECTIONS } from "@/lib/mate";

/**
 * Segments: the places where a five can still be made. A segment is five
 * points in a row, and is a colour's when it holds that colour's stones
 * only. One of Black's with another black stone right before or after it
 * can only become an overline, and is left out.
 */

const BOARD_SIZE = 15;
const SEGMENT_LENGTH = 5;

interface Segment {
  from: PointDto;
  direction: number;
  player: PlayerDto;
  /** The stones it holds, one at least. */
  stones: number;
}

/** A stretch of a line of the board covered by one colour's segments, all
 * alike along it. */
export interface SegmentRun {
  from: PointDto;
  to: PointDto;
  player: PlayerDto;
  /** The most stones a segment over the stretch holds. */
  stones: number;
  /** Whether several segments with that many stones cover it. */
  several: boolean;
  /** Whether the other colour has a run on the same stretch. */
  shared: boolean;
}

/** How much an empty point is worth to each colour: the squares of the
 * stones of the segments through it, summed. */
export interface SegmentPoint {
  point: PointDto;
  black: number;
  white: number;
}

export interface SegmentsView {
  runs: SegmentRun[];
  points: SegmentPoint[];
}

/** The fewest stones of a segment drawn as a line: those of one are too
 * many to read, and only count for the points. */
const MIN_RUN_STONES = 2;

const key = (x: number, y: number) => `${x},${y}`;

/** The segments of the position of `stones`, as the board shows them. */
export function segmentsView(stones: StoneDto[]): SegmentsView {
  const board = new Map(
    stones.map((s) => [key(s.point.x, s.point.y), s.player]),
  );
  const segments = findSegments(board);
  return {
    runs: segmentRuns(segments.filter((s) => s.stones >= MIN_RUN_STONES)),
    points: segmentPoints(segments, board),
  };
}

function onBoard(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

/** The segments with a stone, all of one colour. */
function findSegments(board: Map<string, PlayerDto>): Segment[] {
  const segments: Segment[] = [];
  LINE_DIRECTIONS.forEach(([dx, dy], direction) => {
    for (let x = 0; x < BOARD_SIZE; x++) {
      for (let y = 0; y < BOARD_SIZE; y++) {
        const at = (k: number) => board.get(key(x + k * dx, y + k * dy));
        const last = SEGMENT_LENGTH - 1;
        if (!onBoard(x + last * dx, y + last * dy)) continue;
        let black = 0;
        let white = 0;
        for (let k = 0; k < SEGMENT_LENGTH; k++) {
          const player = at(k);
          if (player === "black") black++;
          else if (player === "white") white++;
        }
        if (black > 0 === white > 0) continue;
        const overline = at(-1) === "black" || at(SEGMENT_LENGTH) === "black";
        if (black > 0 && overline) continue;
        segments.push({
          from: { x, y },
          direction,
          player: black > 0 ? "black" : "white",
          stones: black + white,
        });
      }
    }
  });
  return segments;
}

/** The segments that overlap on a line merged into runs, those of fewer
 * stones first. */
function segmentRuns(segments: Segment[]): SegmentRun[] {
  // Per step from a point to the next along a direction: the most stones
  // of a segment over it, and how many segments hold as many.
  type Step = { stones: number; count: number };
  const steps = new Map<string, Step>();
  const stepKey = (player: PlayerDto, direction: number, p: PointDto) =>
    `${player},${direction},${p.x},${p.y}`;
  for (const { from, direction, player, stones } of segments) {
    const [dx, dy] = LINE_DIRECTIONS[direction];
    for (let k = 0; k < SEGMENT_LENGTH - 1; k++) {
      const id = stepKey(player, direction, {
        x: from.x + k * dx,
        y: from.y + k * dy,
      });
      const step = steps.get(id);
      if (!step || stones > step.stones) steps.set(id, { stones, count: 1 });
      else if (stones === step.stones) step.count++;
    }
  }

  const runs: SegmentRun[] = [];
  for (const player of ["black", "white"] as const) {
    const other = player === "black" ? "white" : "black";
    LINE_DIRECTIONS.forEach(([dx, dy], direction) => {
      const look = (p: PointDto) => {
        const step = steps.get(stepKey(player, direction, p));
        return (
          step && {
            stones: step.stones,
            several: step.count > 1,
            shared: steps.has(stepKey(other, direction, p)),
          }
        );
      };
      for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
          const from = { x, y };
          const here = look(from);
          if (!here) continue;
          const alike = (p: PointDto) => {
            const step = look(p);
            return (
              step !== undefined &&
              step.stones === here.stones &&
              step.several === here.several &&
              step.shared === here.shared
            );
          };
          // Within a run, not at its start.
          if (alike({ x: x - dx, y: y - dy })) continue;
          let to = { x: x + dx, y: y + dy };
          while (alike(to)) to = { x: to.x + dx, y: to.y + dy };
          runs.push({ from, to, player, ...here });
        }
      }
    });
  }
  return runs.sort((a, b) => a.stones - b.stones);
}

function segmentPoints(
  segments: Segment[],
  board: Map<string, PlayerDto>,
): SegmentPoint[] {
  const points = new Map<string, SegmentPoint>();
  for (const { from, direction, player, stones } of segments) {
    const [dx, dy] = LINE_DIRECTIONS[direction];
    for (let k = 0; k < SEGMENT_LENGTH; k++) {
      const point = { x: from.x + k * dx, y: from.y + k * dy };
      const id = key(point.x, point.y);
      if (board.has(id)) continue;
      const entry = points.get(id) ?? { point, black: 0, white: 0 };
      entry[player] += stones * stones;
      points.set(id, entry);
    }
  }
  return [...points.values()];
}
