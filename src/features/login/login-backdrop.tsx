import { cn } from "cn";

import { ThemeToggle } from "./theme-toggle";

/** Centre of the drawing; every ring and its arc turn around this point. */
const CENTER = { x: 720, y: 450 } as const;

type OrbitDot = {
  cx: number;
  cy: number;
  r: number;
  /** Token of the filled dot; without it the dot is an amber outline. */
  fill?: string;
};

type Orbit = {
  radius: number;
  className: string;
  /** Length of the amber arc on the ring, in drawing units. */
  arc: number;
  arcWidth: number;
  arcOpacity: number;
  dots: readonly OrbitDot[];
};

const AMBER = "var(--accent-default)";

/** The coloured dots use the role avatar tokens: people around the evaluated person. */
const ORBITS: readonly Orbit[] = [
  {
    radius: 330,
    className: "login-orbit-1",
    arc: 380,
    arcWidth: 5,
    arcOpacity: 1,
    dots: [
      { cx: 1050, cy: 450, r: 13, fill: AMBER },
      { cx: 470, cy: 235, r: 8 },
    ],
  },
  {
    radius: 430,
    className: "login-orbit-2",
    arc: 240,
    arcWidth: 3,
    arcOpacity: 0.6,
    dots: [
      { cx: 1092, cy: 235, r: 11, fill: "var(--avatar-mentor)" },
      { cx: 416, cy: 754, r: 15, fill: AMBER },
      { cx: 348, cy: 665, r: 7 },
    ],
  },
  {
    radius: 545,
    className: "login-orbit-3",
    arc: 520,
    arcWidth: 4,
    arcOpacity: 0.45,
    dots: [
      { cx: 175, cy: 450, r: 14, fill: "var(--avatar-katilimci)" },
      { cx: 1192, cy: 722, r: 17, fill: AMBER },
      { cx: 1105, cy: 64, r: 9 },
    ],
  },
  {
    radius: 675,
    className: "login-orbit-4",
    arc: 700,
    arcWidth: 3,
    arcOpacity: 0.3,
    dots: [
      { cx: 1354, cy: 219, r: 15, fill: "var(--avatar-direktor)" },
      { cx: 86, cy: 681, r: 12, fill: AMBER },
    ],
  },
];

/**
 * Signed-out screen chrome: no top bar. "360°" rings turn slowly behind the sign-in
 * card (`login-orbit`, globals.css) and the theme toggle is pinned to the bottom-right
 * corner; the demo sign-in button sits left of it (`DemoLoginMenu`).
 *
 * The rings share the centre of the sign-in content: `/giris` centres it in the screen,
 * 36px higher on phones to clear the corner buttons, and `top-*` below follows that.
 * The minimum width keeps the inner ring (365px) outside the corners of the card.
 */
export function LoginBackdrop() {
  return (
    <>
      <div
        aria-hidden="true"
        data-login-backdrop=""
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-screen overflow-hidden bg-[var(--bg-canvas)]"
      >
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          className="absolute top-[calc(50%-2.25rem)] left-1/2 h-auto w-[max(1593px,100vw,160vh)] max-w-none -translate-x-1/2 -translate-y-1/2 overflow-visible sm:top-1/2"
        >
          <defs>
            <radialGradient id="login-glow">
              <stop offset="0" style={{ stopColor: AMBER, stopOpacity: 0.3 }} />
              <stop offset="1" style={{ stopColor: AMBER, stopOpacity: 0 }} />
            </radialGradient>
          </defs>
          <circle cx={CENTER.x} cy={CENTER.y} r="620" fill="url(#login-glow)" />
          {ORBITS.map((orbit) => (
            <g key={orbit.radius} data-login-orbit="">
              <circle
                cx={CENTER.x}
                cy={CENTER.y}
                r={orbit.radius}
                stroke="var(--accent-text)"
                strokeOpacity="0.32"
                strokeWidth="1.5"
              />
              <g className={cn("login-orbit", orbit.className)}>
                <circle
                  cx={CENTER.x}
                  cy={CENTER.y}
                  r={orbit.radius}
                  stroke={AMBER}
                  strokeOpacity={orbit.arcOpacity}
                  strokeWidth={orbit.arcWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${orbit.arc} ${Math.ceil(2 * Math.PI * orbit.radius) - orbit.arc}`}
                />
                {orbit.dots.map((dot) => (
                  <circle
                    key={`${dot.cx}-${dot.cy}`}
                    cx={dot.cx}
                    cy={dot.cy}
                    r={dot.r}
                    fill={dot.fill ?? "var(--bg-canvas)"}
                    stroke={dot.fill ? "var(--bg-canvas)" : AMBER}
                    strokeWidth="3"
                  />
                ))}
              </g>
            </g>
          ))}
        </svg>
      </div>
      <div className="fixed right-6 bottom-6 z-40 rounded-[var(--radius-button)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-0.5 shadow-[var(--shadow-rest)]">
        <ThemeToggle />
      </div>
    </>
  );
}
