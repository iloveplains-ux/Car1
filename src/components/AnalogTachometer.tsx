import React from 'react';
import type { F40Telemetry } from '../sim/f40Physics';
import type { HudTheme } from '../sim/hudSettings';

interface AnalogTachometerProps {
  telemetry: F40Telemetry;
  theme: HudTheme;
  showShiftLights: boolean;
}

export const AnalogTachometer: React.FC<AnalogTachometerProps> = ({
  telemetry,
  theme,
  showShiftLights,
}) => {
  const maxRpm = 8000;
  const rpmRatio = Math.min(1, Math.max(0, telemetry.rpm / maxRpm));

  const startAngle = -215;
  const sweepAngle = 250;
  const needleAngle = startAngle + rpmRatio * sweepAngle;

  const gearLabel =
    telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  const shiftAlert = telemetry.rpm >= 7150;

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

  const activeEndAngle = startAngle + rpmRatio * sweepAngle;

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

  return (
    <div className="relative bg-[#0a0c10]/92 border border-white/10 rounded-2xl p-3 w-[224px] h-[224px] flex items-center justify-center shrink-0">
      {/* Shift Light Strip */}
      {showShiftLights && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 z-10">
          {[6200, 6600, 6950, 7250, 7550].map((thresh, idx) => {
            const lit = telemetry.rpm >= thresh;
            const bg = !lit
              ? 'bg-zinc-800'
              : idx >= 3
              ? 'bg-red-500'
              : 'bg-amber-400';
            return <span key={thresh} className={`w-2.5 h-1 rounded-sm ${bg}`} />;
          })}
        </div>
      )}

      {!showShiftLights && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center z-10">
          <span className="text-[9px] font-mono-tech tracking-wider text-zinc-400 uppercase">
            Tipo F120A
          </span>
        </div>
      )}

      <svg viewBox="0 0 200 200" className="w-full h-full">
        {/* Outer background track */}
        <path
          d={describeArc(100, 100, 82, startAngle, startAngle + sweepAngle)}
          fill="none"
          stroke="#1f2430"
          strokeWidth="9"
          strokeLinecap="butt"
        />

        {/* Redline danger zone (7,000 - 8,000 rpm) */}
        <path
          d={describeArc(
            100,
            100,
            82,
            startAngle + (7000 / maxRpm) * sweepAngle,
            startAngle + sweepAngle,
          )}
          fill="none"
          stroke="#991b1b"
          strokeWidth="9"
        />

        {/* Live active RPM sweep */}
        {rpmRatio > 0.01 && (
          <path
            d={describeArc(100, 100, 82, startAngle, activeEndAngle)}
            fill="none"
            stroke={shiftAlert ? '#ef4444' : themeAccentColor}
            strokeWidth="9"
          />
        )}

        {/* Major RPM ticks 0..8 */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
          const ang = startAngle + (num / 8) * sweepAngle;
          const inner = polarToCartesian(100, 100, 68, ang);
          const outer = polarToCartesian(100, 100, 76, ang);
          const labelPos = polarToCartesian(100, 100, 56, ang);
          const isRed = num >= 7;
          return (
            <g key={num}>
              <line
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={isRed ? '#ef4444' : '#71717a'}
                strokeWidth="2"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 4}
                textAnchor="middle"
                fill={isRed ? '#f87171' : '#a1a1aa'}
                fontSize="11"
                fontFamily="Oxanium, sans-serif"
                fontWeight="600"
              >
                {num}
              </text>
            </g>
          );
        })}

        {/* Intermediate minor ticks */}
        {Array.from({ length: 32 }).map((_, i) => {
          const ratio = i / 32;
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

      {/* Center Readout: Gear & RPM */}
      <div className="absolute inset-0 flex flex-col items-center justify-end pb-4 pointer-events-none">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-display text-4xl font-bold leading-none ${
              shiftAlert ? 'text-red-500 animate-pulse' : themeTextColor
            }`}
          >
            {gearLabel}
          </span>
          <span className="text-[10px] text-zinc-500 font-mono-tech tracking-wider">
            MANUAL
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-1">
          <span className="font-display tabular-nums text-2xl font-bold text-white leading-none">
            {Math.round(telemetry.rpm)}
          </span>
          <span className="text-[10px] text-zinc-400 font-medium">RPM</span>
        </div>
        <div className="text-[10px] text-zinc-500 font-mono-tech tabular-nums">
          8000 MAX · 5-SPEED
        </div>
      </div>
    </div>
  );
};
