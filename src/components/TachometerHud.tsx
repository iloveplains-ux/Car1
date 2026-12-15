import React from 'react';
import type { F40Telemetry } from '../sim/f40Physics';
import type { HudConfig } from '../sim/hudSettings';
import { AnalogSpeedometer } from './AnalogSpeedometer';
import { AnalogTachometer } from './AnalogTachometer';
import { AuxiliaryGaugesPod } from './AuxiliaryGaugesPod';

interface TachometerHudProps {
  telemetry: F40Telemetry;
  config: HudConfig;
}

export const TachometerHud: React.FC<TachometerHudProps> = ({
  telemetry,
  config,
}) => {
  const {
    gaugePosition,
    scale,
    theme,
    speedUnit,
    pressureUnit,
    tempUnit,
    showSpeedometer,
    showTachometer,
    showAuxGauges,
    showGForce,
    showPedals,
    showShiftLights,
  } = config;

  if (!showSpeedometer && !showTachometer && !showAuxGauges && !showGForce && !showPedals) {
    return null;
  }

  // Positioning & Alignment
  const posClass =
    gaugePosition === 'bottom-center'
      ? 'bottom-5 left-1/2 -translate-x-1/2 justify-center'
      : gaugePosition === 'bottom-left'
      ? 'bottom-5 left-5 justify-start'
      : 'bottom-5 right-5 justify-end'; // bottom-right default

  // Scale classes
  const scaleClass =
    scale === 'compact'
      ? 'scale-[0.84]'
      : scale === 'large'
      ? 'scale-[1.14]'
      : 'scale-100';

  const originClass =
    gaugePosition === 'bottom-center'
      ? 'origin-bottom'
      : gaugePosition === 'bottom-left'
      ? 'origin-bottom-left'
      : 'origin-bottom-right';

  return (
    <div
      className={`fixed ${posClass} z-20 pointer-events-none select-none transition-all duration-200`}
    >
      <div className={`flex items-end gap-3 ${scaleClass} ${originClass} transition-transform duration-150`}>
        {/* Aux Gauges Pod (Boost, Oil P, Water T, Fuel, G-meter, Pedals) */}
        {(showAuxGauges || showGForce || showPedals) && (
          <AuxiliaryGaugesPod
            telemetry={telemetry}
            theme={theme}
            pressureUnit={pressureUnit}
            tempUnit={tempUnit}
            showAuxGauges={showAuxGauges}
            showGForce={showGForce}
            showPedals={showPedals}
          />
        )}

        {/* Large Analog Speedometer */}
        {showSpeedometer && (
          <AnalogSpeedometer
            telemetry={telemetry}
            unit={speedUnit}
            theme={theme}
          />
        )}

        {/* Large Analog Tachometer */}
        {showTachometer && (
          <AnalogTachometer
            telemetry={telemetry}
            theme={theme}
            showShiftLights={showShiftLights}
          />
        )}
      </div>
    </div>
  );
};
