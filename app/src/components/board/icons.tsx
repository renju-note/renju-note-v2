import type { PlayerDto } from "@/engine/types";

/** lucide's `numbers` icon (ISC), newer than the lucide-react in use. */
export function NumbersIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m10 4 2.6-1.95a.25.25 0 0 1 .4.2V10" />
      <path d="M16 14.535A4 4 0 0 1 18 14a2 2 0 0 1 0 4 2 2 0 0 1 0 4 4 4 0 0 1-2-.535" />
      <path d="M8 22H4.5a.5.5 0 0 1-.5-.5c0-2.68 4-2.932 4-5.5a2 2 0 0 0-2-2 2.5 2.5 0 0 0-2 1" />
    </svg>
  );
}

/** A stone with a pen's tip on it: adding stones of its colour. Drawn in
 * lucide's 24-unit square and stroke, to sit among its icons. */
export function StonePenIcon({ color }: { color: PlayerDto }) {
  // lucide's pencil, scaled to 0.55 and moved so that its tip rests on the
  // stone; its stroke widened back to the icons' 2.
  const pencil = (
    <>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </>
  );
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle
        cx={9}
        cy={15}
        r={7.5}
        fill={color === "black" ? "currentColor" : "none"}
        fillOpacity={0.8}
      />
      <g transform="translate(10.3 0.5) scale(0.55)" strokeWidth={2 / 0.55}>
        {/* A halo in the button's colour keeps the pen apart from the
            stone under it. */}
        <g stroke="var(--background)" strokeWidth={5.5 / 0.55}>
          {pencil}
        </g>
        <g fill="var(--background)">{pencil}</g>
      </g>
    </svg>
  );
}
