import React from 'react';
import type { F40Telemetry } from '../sim/f40Physics';
import type { HudTheme, SpeedUnit } from '../sim/hudSettings';

interface AnalogSpeedometerProps {
  telemetry: F40Telemetry;
  unit: SpeedUnit;
  theme: HudTheme;
}

export const AnalogSpeedometer: React.FC<AnalogSpeedometerProps> = ({
  telemetry,
  unit,
  theme,
}) => {
  const isMph = unit === 'mph';
  const currentSpeed = isMph ? telemetry.speedMph : telemetry.speedKmh;
  const maxSpeed = isMph ? 225 : 360;
  const speedRatio = Math.min(1, Math.max(0, currentSpeed / maxSpeed));

  // Sweep from -215 deg to +35 deg (250 deg total sweep matching Veglia tachometer)
  const startAngle = -215;
  const sweepAngle = 250;
  const needleAngle = startAngle + speedRatio * sweepAngle;

  const polarToCartesian = (cx: number, cy: number, r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const p0 = polarToCartesian(cx, cy, r, a0);
    const p1 = polarToCartesian(cx, cy, r, a1);
    const largeArc = a1 - a0 <= 180 ? '0' : '1';
    return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${largeArc} 1 ${p1.x} ${p1.y}`;
  };

  const activeEndAngle = startAngle + speedRatio * sweepAngle;

  const themeAccentColor =
    theme === 'scuderia'
      ? '#ef4444'
      : theme === 'giallo'
      ? '#facc15'
      : theme === 'monochrome'
      ? '#38bdf8'
      : '#f59e0b'; // veglia amber

  const themeTextColor =
    theme === 'scuderia'
      ? 'text-red-400'
      : theme === 'giallo'
      ? 'text-yellow-400'
      : theme === 'monochrome'
      ? 'text-sky-300'
      : 'text-amber-400';

  // Major tick labels: for km/h: 0, 40, 80, 120, 160, 200, 240, 280, 320, 360 (9 intervals)
  // for mph: 0, 25, 50, 75, 100, 125, 150, 175, 200, 225 (9 intervals)
  const majorTicks = isMph
    ? [0, 25, 50, 75, 100, 125, 150, 175, 200, 225]
    : [0, 40, 80, 120, 160, 200, 240, 280, 320, 360];

  return (
    <div className="relative bg-[#0a0c10]/92 border border-white/10 rounded-2xl p-3 w-[224px] h-[224px] flex items-center justify-center shrink-0">
      {/* Top Brand Label */}
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center z-10">
        <span className="text-[9px] font-mono-tech tracking-wider text-zinc-400 uppercase">
          Veglia Borletti
        </span>
      </div>

      <svg viewBox="0 0 200 200" className="w-full h-full">
        {/* Outer background track */}
        <path
          d={describeArc(100, 100, 82, startAngle, startAngle + sweepAngle)}
          fill="none"
          stroke="#1f2430"
          strokeWidth="9"
          strokeLinecap="butt"
        />

        {/* High-speed zone highlight (>200 km/h / 125 mph) */}
        <path
          d={describeArc(
            100,
            100,
            82,
            startAngle + (0.55 * sweepAngle),
            startAngle + sweepAngle,
          )}
          fill="none"
          stroke="#7f1d1d"
          strokeWidth="9"
        />

        {/* Active speed sweep */}
        {speedRatio > 0.01 && (
          <path
            d={describeArc(100, 100, 82, startAngle, activeEndAngle)}
            fill="none"
            stroke={themeAccentColor}
            strokeWidth="9"
          />
        )}

        {/* Major ticks and numbers */}
        {majorTicks.map((val, idx) => {
          const ratio = idx / (majorTicks.length - 1);
          const ang = startAngle + ratio * sweepAngle;
          const inner = polarToCartesian(100, 100, 69, ang);
          const outer = polarToCartesian(100, 100, 76, ang);
          const labelPos = polarToCartesian(100, 100, 56, ang);
          const isHigh = ratio >= 0.75;

          return (
            <g key={val}>
              <line
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={isHigh ? '#ef4444' : '#71717a'}
                strokeWidth="2"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 3.5}
                textAnchor="middle"
                fill={isHigh ? '#f87171' : '#a1a1aa'}
                fontSize="10"
                fontFamily="Oxanium, sans-serif"
                fontWeight="600"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* Intermediate minor ticks */}
        {Array.from({ length: 36 }).map((_, i) => {
          const ratio = i / 36;
          const ang = startAngle + ratio * sweepAngle;
          const inner = polarToCartesian(100, 100, 72, ang);
          const outer = polarToCartesian(100, 100, 76, ang);
          return (
            <line
              key={i}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="#3f3f46"
              strokeWidth="1"
            />
          );
        })}

        {/* Physical needle */}
        <g transform={`rotate(${needleAngle + 90} 100 100)`}>
          <polygon points="98,108 102,108 100.7,26 99.3,26" fill="#dc2626" />
          <circle cx="100" cy="100" r="6" fill="#27272a" stroke="#52525b" strokeWidth="1.5" />
        </g>
      </svg>

      {/* Center Readout: Large Digital Speed & Trip */}
      <div className="absolute inset-0 flex flex-col items-center justify-end pb-4 pointer-events-none">
        <div className="flex items-baseline gap-1">
          <span className="font-display tabular-nums text-3xl font-bold text-white leading-none">
            {Math.round(currentSpeed)}
          </span>
          <span className={`text-[11px] font-semibold uppercase ${themeTextColor}`}>
            {unit}
          </span>
        </div>
        <div className="mt-1 text-[10px] text-zinc-500 font-mono-tech tabular-nums">
          TRIP {telemetry.tripKm.toFixed(1)} {isMph ? 'mi' : 'km'}
        </div>
        <div className="text-[10px] text-zinc-600 font-mono-tech tabular-nums">
          TOP {Math.round(isMph ? telemetry.topSpeedKmh * 0.621371 : telemetry.topSpeedKmh)} {unit}
        </div>
      </div>
    </div>
  );
};
