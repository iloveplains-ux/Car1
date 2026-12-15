import React from 'react';
import type { F40Telemetry } from '../sim/f40Physics';
import type { HudTheme, PressureUnit, TempUnit } from '../sim/hudSettings';

interface AuxiliaryGaugesPodProps {
  telemetry: F40Telemetry;
  theme: HudTheme;
  pressureUnit: PressureUnit;
  tempUnit: TempUnit;
  showAuxGauges: boolean;
  showGForce: boolean;
  showPedals: boolean;
}

export const AuxiliaryGaugesPod: React.FC<AuxiliaryGaugesPodProps> = ({
  telemetry,
  theme,
  pressureUnit,
  tempUnit,
  showAuxGauges,
  showGForce,
  showPedals,
}) => {
  const isPsi = pressureUnit === 'psi';
  const isFahrenheit = tempUnit === 'f';

  // Pressure conversions: 1 bar = 14.5038 psi
  const displayBoost = isPsi ? telemetry.boostBar * 14.5038 : telemetry.boostBar;
  const boostUnitStr = isPsi ? 'psi' : 'bar';
  const boostNormalized = Math.max(0, Math.min(1, (telemetry.boostBar + 0.55) / 1.65));
  const boostPositive = telemetry.boostBar > 0.02;

  const displayOilP = isPsi ? telemetry.oilPressureBar * 14.5038 : telemetry.oilPressureBar;
  const oilPNormalized = Math.max(0, Math.min(1, telemetry.oilPressureBar / 10));

  // Temperature conversions: F = C * 1.8 + 32
  const displayWaterT = isFahrenheit ? telemetry.waterTempC * 1.8 + 32 : telemetry.waterTempC;
  const waterTNormalized = Math.max(0, Math.min(1, (telemetry.waterTempC - 50) / 70));

  const displayOilT = isFahrenheit ? telemetry.oilTempC * 1.8 + 32 : telemetry.oilTempC;
  const oilTNormalized = Math.max(0, Math.min(1, (telemetry.oilTempC - 50) / 80));
  const tempUnitStr = isFahrenheit ? '°F' : '°C';

  // Lateral G & Longitudinal G
  const latGPercent = Math.min(1, Math.abs(telemetry.lateralG) / 1.25) * 50;
  const latGSign = telemetry.lateralG >= 0 ? 1 : -1;

  // G-Force 2D bubble position (-1.25g to +1.25g mapped to -20px to +20px)
  const gBubbleX = Math.max(-20, Math.min(20, (telemetry.lateralG / 1.25) * 20));
  const gBubbleY = Math.max(-20, Math.min(20, (-telemetry.longitudinalG / 1.25) * 20));

  const themeAccentColor =
    theme === 'scuderia'
      ? 'text-red-400'
      : theme === 'giallo'
      ? 'text-yellow-400'
      : theme === 'monochrome'
      ? 'text-sky-300'
      : 'text-amber-400';

  if (!showAuxGauges && !showGForce && !showPedals) {
    return null;
  }

  return (
    <div className="bg-[#0a0c10]/92 border border-white/10 rounded-2xl p-3 flex flex-col gap-2.5 w-[212px] shrink-0">
      {/* 1. Twin-Turbo Boost Gauge */}
      {showAuxGauges && (
        <div>
          <div className="flex items-baseline justify-between text-[11px] text-zinc-400 mb-1">
            <span>Twin-Turbo</span>
            <span
              className={`font-mono-tech tabular-nums font-semibold ${
                telemetry.boostBar > 0.8
                  ? 'text-red-400'
                  : boostPositive
                  ? themeAccentColor
                  : 'text-zinc-300'
              }`}
            >
              {displayBoost >= 0 ? '+' : ''}
              {displayBoost.toFixed(isPsi ? 1 : 2)} {boostUnitStr}
            </span>
          </div>
          <div className="h-2 w-full bg-zinc-800/90 rounded-sm overflow-hidden relative">
            <div className="absolute left-[33.3%] top-0 bottom-0 w-px bg-white/30 z-10" />
            <div
              className={`h-full transition-[width] duration-75 ${
                telemetry.boostBar > 0.75
                  ? 'bg-red-500'
                  : boostPositive
                  ? 'bg-amber-400'
                  : 'bg-zinc-500'
              }`}
              style={{ width: `${boostNormalized * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* 2. Oil Pressure & Coolant Temp Split */}
      {showAuxGauges && (
        <div className="grid grid-cols-2 gap-2 pt-0.5 border-t border-white/5">
          {/* Oil Pressure */}
          <div>
            <div className="flex items-baseline justify-between text-[10px] text-zinc-400 mb-0.5">
              <span>Oil P</span>
              <span className="font-mono-tech tabular-nums text-zinc-200">
                {displayOilP.toFixed(isPsi ? 0 : 1)}
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className={`h-full ${
                  telemetry.oilPressureBar < 2.0
                    ? 'bg-red-500'
                    : telemetry.oilPressureBar > 6.0
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${oilPNormalized * 100}%` }}
              />
            </div>
          </div>

          {/* Water Temp */}
          <div>
            <div className="flex items-baseline justify-between text-[10px] text-zinc-400 mb-0.5">
              <span>Water</span>
              <span className="font-mono-tech tabular-nums text-zinc-200">
                {Math.round(displayWaterT)}{tempUnitStr}
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className={`h-full ${
                  telemetry.waterTempC > 102
                    ? 'bg-red-500'
                    : telemetry.waterTempC > 95
                    ? 'bg-amber-400'
                    : 'bg-sky-400'
                }`}
                style={{ width: `${waterTNormalized * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 3. Oil Temp & Fuel Level Split */}
      {showAuxGauges && (
        <div className="grid grid-cols-2 gap-2 border-t border-white/5 pt-0.5">
          {/* Oil Temp */}
          <div>
            <div className="flex items-baseline justify-between text-[10px] text-zinc-400 mb-0.5">
              <span>Oil T</span>
              <span className="font-mono-tech tabular-nums text-zinc-200">
                {Math.round(displayOilT)}{tempUnitStr}
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className={`h-full ${
                  telemetry.oilTempC > 115
                    ? 'bg-red-500'
                    : telemetry.oilTempC > 100
                    ? 'bg-amber-400'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${oilTNormalized * 100}%` }}
              />
            </div>
          </div>

          {/* Fuel Level */}
          <div>
            <div className="flex items-baseline justify-between text-[10px] text-zinc-400 mb-0.5">
              <span>Fuel</span>
              <span className={`font-mono-tech tabular-nums ${telemetry.fuelRatio < 0.15 ? 'text-red-400' : 'text-zinc-200'}`}>
                {Math.round(telemetry.fuelRatio * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className={`h-full ${telemetry.fuelRatio < 0.15 ? 'bg-red-500' : 'bg-emerald-400'}`}
                style={{ width: `${telemetry.fuelRatio * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. 2D Lateral & Longitudinal G-Force Meter */}
      {showGForce && (
        <div className="border-t border-white/5 pt-1">
          <div className="flex items-baseline justify-between text-[11px] text-zinc-400 mb-1">
            <span>G-Force</span>
            <div className="flex items-center gap-1.5 font-mono-tech tabular-nums text-zinc-200 text-[10px]">
              <span>L {Math.abs(telemetry.lateralG).toFixed(2)}</span>
              <span>·</span>
              <span>A {telemetry.longitudinalG.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* 2D G-Bubble Target */}
            <div className="relative w-11 h-11 bg-zinc-900 rounded-full border border-white/20 flex items-center justify-center overflow-hidden shrink-0">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-full h-px bg-white/15" />
                <div className="h-full w-px bg-white/15 absolute" />
              </div>
              {/* 1.01g Skidpad benchmark circle */}
              <div className="w-7 h-7 rounded-full border border-dashed border-white/25" />
              {/* Active G point */}
              <div
                className="absolute w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
                style={{
                  transform: `translate(${gBubbleX}px, ${gBubbleY}px)`,
                }}
              />
            </div>

            {/* Lateral G Horizontal Bar */}
            <div className="flex-1">
              <div className="h-2 w-full bg-zinc-800 rounded-sm overflow-hidden relative">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/35 z-10" />
                <div
                  className="absolute top-0 bottom-0 bg-amber-400"
                  style={{
                    left: latGSign >= 0 ? '50%' : `${50 - latGPercent}%`,
                    width: `${latGPercent}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[8px] text-zinc-500 font-mono-tech mt-0.5">
                <span>◀ L</span>
                <span>1.01G</span>
                <span>R ▶</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Throttle & Brake Pedals */}
      {showPedals && (
        <div className="border-t border-white/5 pt-1">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-red-500 transition-[width] duration-75"
                  style={{ width: `${telemetry.brake * 100}%` }}
                />
              </div>
            </div>
            <span className="text-[9px] text-zinc-500 font-mono-tech shrink-0">BRK / THR</span>
            <div className="flex-1">
              <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-[width] duration-75"
                  style={{ width: `${telemetry.throttle * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
