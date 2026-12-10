// "Your home" drawing from design.md section 6. Only draws the devices the site really has.

export interface SceneDevice {
  // online and approved: drawn in the accent colour, otherwise grey
  active: boolean;
  // has a DISPATCHED row in the active interval
  flowing: boolean;
}

interface HomeSceneProps {
  solar?: SceneDevice;
  battery?: SceneDevice & { soc: number | null };
  ev?: SceneDevice & { curtailed: boolean };
  label: string;
}

const v = (name: string) => `var(--color-${name})`;
const ink = { stroke: v("text"), strokeOpacity: 0.55, strokeWidth: 2 };

export function HomeScene({ solar, battery, ev, label }: HomeSceneProps) {
  const colour = (device?: SceneDevice) => (device?.active ? v("accent") : v("device-off"));
  const batteryFill = battery?.soc != null ? Math.round((48 * battery.soc) / 100) : 0;

  return (
    <svg viewBox="0 0 560 260" className="block h-auto w-full" role="img" aria-label={label}>
      {/* cloud and ground marks, hidden on very small screens */}
      <g
        className="max-[400px]:hidden"
        fill="none"
        stroke={v("text")}
        strokeOpacity={0.18}
        strokeWidth={2}
        strokeLinecap="round"
      >
        <path d="M300 44c0-10 8-16 16-16 6 0 11 3 13 8 2-1 4-2 6-2 7 0 12 5 12 11 0 1 0 2-1 3h-46" />
        <path d="M24 238h8M44 238h6M330 238h10M430 238h8M520 238h6" />
      </g>

      <g className="max-[400px]:hidden" {...ink} strokeLinejoin="round">
        <path d="M46 230v-50" fill="none" strokeLinecap="round" />
        <ellipse cx="46" cy="144" rx="30" ry="36" fill={v("scene-tree")} />
        <path d="M46 180v-40M46 166l-11-10M46 154l10-9" fill="none" strokeLinecap="round" strokeOpacity={0.45} />
      </g>

      <g {...ink} strokeLinejoin="round" strokeLinecap="round">
        <rect x="220" y="90" width="16" height="30" fill={v("scene-roof")} />
        <path d="M102 142h156v88H102z" fill={v("scene-wall")} />
        <path d="M84 144 180 76l96 68z" fill={v("scene-roof")} />
        <rect x="116" y="158" width="32" height="28" rx="3" fill={v("scene-window")} />
        <path d="M132 158v28M116 172h32" fill="none" />
        <rect x="212" y="158" width="32" height="28" rx="3" fill={v("scene-window")} />
        <path d="M228 158v28M212 172h32" fill="none" />
        <path d="M167 230v-46a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v46z" fill={v("surface")} />
        <circle cx="187" cy="208" r="1.5" fill={v("text")} />
      </g>
      <path d="M8 230h544" stroke={v("text")} strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />

      {solar && (
        <>
          <g stroke={colour(solar)} strokeWidth={2} strokeLinejoin="round">
            <path d="M138 134 158 110h44l20 24z" fill={v("scene-panel")} />
            <path
              d="M152 134l12-24M166 134l6-24M180 134v-24M194 134l-6-24M208 134l-12-24M148 122h64"
              fill="none"
              strokeWidth={1.4}
            />
          </g>
          <g stroke={v("scene-sun")} strokeWidth={2} strokeLinecap="round" fill="none">
            <circle cx="96" cy="44" r="12" fill={v("scene-sun-fill")} />
            <path d="M96 22v-6M96 72v-6M74 44h-6M124 44h-6M80 28l-4-4M112 60l4 4M80 60l-4 4M112 28l4-4" />
          </g>
        </>
      )}

      {battery && (
        <>
          <rect x="272" y="172" width="30" height="58" rx="5" fill={v("surface")} stroke={colour(battery)} strokeWidth={2.2} />
          <path d="M282 168h10" stroke={colour(battery)} strokeWidth={3} strokeLinecap="round" />
          {batteryFill > 0 && (
            <rect
              x="277"
              y={224 - batteryFill}
              width="20"
              height={batteryFill}
              rx="2"
              fill={colour(battery)}
              fillOpacity={0.85}
            />
          )}
        </>
      )}

      {ev && (
        <>
          <g {...ink} strokeLinejoin="round" strokeLinecap="round">
            <path d="M336 214v-12l12-16h44l16 16h10v12z" fill={v("scene-wall")} />
            <path d="M352 190h18v12h-26zM376 190h14l10 12h-24z" fill={v("scene-window")} />
            <circle cx="354" cy="221" r="8" fill={v("scene-roof")} />
            <circle cx="402" cy="221" r="8" fill={v("scene-roof")} />
          </g>
          <g stroke={colour(ev)} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
            <rect x="316" y="186" width="12" height="44" rx="3" fill={v("surface")} />
            <path d="M319 194h6" strokeWidth={2} />
            <path d="M322 200c0 14 8 14 14 10" fill="none" strokeWidth={1.8} />
          </g>
        </>
      )}

      {/* utility pole stands for the grid */}
      <g {...ink} strokeLinejoin="round" strokeLinecap="round">
        <path d="M478 72c30 12 56 14 82 10M504 72c20 10 38 12 56 10M530 72c10 6 20 8 30 8" fill="none" strokeOpacity={0.35} />
        <rect x="500" y="66" width="8" height="164" rx="2" fill={v("scene-roof")} />
        <rect x="472" y="78" width="64" height="6" rx="2" fill={v("scene-roof")} />
        <path d="M478 78v-6M504 66v-4M530 78v-6" fill="none" />
        <rect x="482" y="98" width="16" height="24" rx="4" fill={v("scene-wall")} />
        <path d="M498 104h2M498 116h2" fill="none" />
      </g>

      {/* flows only go from a device to the pole, never between devices */}
      {solar?.flowing && <FlowLine d="M206 108c90-40 210-30 272 0" />}
      {battery?.flowing && <FlowLine d="M296 166c40-34 120-58 182-60" />}
      {ev?.flowing && !ev.curtailed && <FlowLine d="M330 188c40-44 96-74 148-80" />}

      {ev?.curtailed && (
        <>
          <circle cx="322" cy="168" r="11" fill={v("surface")} stroke={colour(ev)} strokeWidth={2} />
          <path d="M318.5 163v10M325.5 163v10" stroke={colour(ev)} strokeWidth={2.4} strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function FlowLine({ d }: { d: string }) {
  return (
    <path
      className="gp-flow"
      d={d}
      fill="none"
      stroke={v("accent")}
      strokeWidth={3}
      strokeLinecap="round"
      strokeDasharray="3 7"
    />
  );
}
