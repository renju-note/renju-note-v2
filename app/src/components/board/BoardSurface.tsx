import type { BoardTheme } from "./board-theme";
import { BOARD_SIZE, CELL, posX, posY, VIEW_SIZE } from "./board-geometry";

const STAR_POINTS: [number, number][] = [
  [3, 3],
  [3, 11],
  [11, 3],
  [11, 11],
  [7, 7],
];

/** The gradients and filters the board is drawn with. */
export function BoardDefs({ theme }: { theme: BoardTheme }) {
  return (
    <defs>
      <linearGradient id="board-surface" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={theme.surface[0]} />
        <stop offset="50%" stopColor={theme.surface[1]} />
        <stop offset="100%" stopColor={theme.surface[2]} />
      </linearGradient>
      <radialGradient id="stone-black" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#3a3a3a" />
        <stop offset="45%" stopColor="#171717" />
        <stop offset="100%" stopColor="#080808" />
      </radialGradient>
      <radialGradient id="stone-white" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="70%" stopColor="#f2f1ec" />
        <stop offset="100%" stopColor="#d8d5cc" />
      </radialGradient>
      <filter id="board-veil" x="-5%" y="-5%" width="110%" height="110%">
        <feGaussianBlur stdDeviation={CELL * 0.12} />
      </filter>
      <filter id="stone-shadow" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow
          dx="0.8"
          dy="1.4"
          stdDeviation="1.2"
          floodColor={theme.shadow}
          floodOpacity="0.35"
        />
      </filter>
    </defs>
  );
}

/** The board itself: its surface, grid and coordinates. */
export function BoardSurface({
  theme,
  veil,
  flat,
}: {
  theme: BoardTheme;
  /** Blurred under a white veil. */
  veil: boolean;
  /** In one colour, without the gradient. */
  flat: boolean;
}) {
  return (
    <>
      <g filter={veil ? "url(#board-veil)" : undefined}>
        {/* Board surface */}
        <rect
          x={0}
          y={0}
          width={VIEW_SIZE}
          height={VIEW_SIZE}
          fill={flat ? theme.surface[1] : "url(#board-surface)"}
        />

        {/* Grid lines */}
        <g stroke={theme.grid} strokeWidth={1.15} strokeOpacity={0.85}>
          {Array.from({ length: BOARD_SIZE }, (_, i) => (
            <g key={i}>
              <line
                x1={posX(i)}
                y1={posY(0)}
                x2={posX(i)}
                y2={posY(BOARD_SIZE - 1)}
              />
              <line
                x1={posX(0)}
                y1={posY(i)}
                x2={posX(BOARD_SIZE - 1)}
                y2={posY(i)}
              />
            </g>
          ))}
        </g>

        {/* Star points */}
        <g fill={theme.grid}>
          {STAR_POINTS.map(([sx, sy]) => (
            <circle
              key={`${sx}-${sy}`}
              cx={posX(sx)}
              cy={posY(sy)}
              r={CELL * 0.09}
            />
          ))}
        </g>

        {/* Coordinates */}
        <g
          fill={theme.grid}
          fontSize={CELL * 0.36}
          fontWeight={500}
          textAnchor="middle"
          dominantBaseline="central"
          opacity={0.85}
        >
          {Array.from({ length: BOARD_SIZE }, (_, i) => (
            <g key={i}>
              <text x={posX(i)} y={VIEW_SIZE - CELL * 0.42}>
                {String.fromCharCode(65 + i)}
              </text>
              <text x={CELL * 0.44} y={posY(i)}>
                {i + 1}
              </text>
            </g>
          ))}
        </g>
      </g>
      {veil && (
        <rect
          x={0}
          y={0}
          width={VIEW_SIZE}
          height={VIEW_SIZE}
          fill="#ffffff"
          opacity={0.4}
        />
      )}
    </>
  );
}
