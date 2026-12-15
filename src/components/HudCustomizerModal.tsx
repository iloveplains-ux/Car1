import React from 'react';
import {
  Check,
  Gauge,
  Layout,
  Palette,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import {
  DEFAULT_HUD_CONFIG,
  GaugePosition,
  HudConfig,
  HudPreset,
  HudScale,
  HudTheme,
  MiniMapPosition,
  PRESET_CONFIGS,
  PressureUnit,
  SpeedUnit,
  TempUnit,
} from '../sim/hudSettings';

interface HudCustomizerModalProps {
  config: HudConfig;
  onChange: (next: HudConfig) => void;
  onClose: () => void;
}

export const HudCustomizerModal: React.FC<HudCustomizerModalProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const update = (patch: Partial<HudConfig>) => {
    onChange({ ...config, ...patch });
  };

  const applyPreset = (preset: HudPreset) => {
    const patch = PRESET_CONFIGS[preset];
    onChange({ ...config, ...patch });
  };

  const handleReset = () => {
    onChange({ ...DEFAULT_HUD_CONFIG });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 pointer-events-auto">
      <div className="relative w-full max-w-xl max-h-[90vh] bg-[#0c0e14] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-none">
                HUD &amp; Gauges Studio
              </h2>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Customize Ferrari F40 cockpit dials, positioning, and instruments
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close (Esc / U)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-xs">
          {/* 1. Quick Presets */}
          <div>
            <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layout className="w-3.5 h-3.5 text-amber-400" />
              <span>Layout Presets</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'standard', name: 'Standard Dual', desc: 'Dials right, map left' },
                { id: 'race-center', name: 'Race Center', desc: 'Dials center, map left' },
                { id: 'minimal', name: 'Pure Focus', desc: 'Tachometer only' },
                { id: 'full-telemetry', name: 'Full Telemetry', desc: 'All 7 working gauges' },
              ].map((p) => {
                const active = config.preset === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p.id as HudPreset)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-amber-400/80 bg-amber-500/10 text-white shadow-[0_0_12px_rgba(251,191,36,0.15)]'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <div className="font-semibold text-xs leading-tight mb-0.5">{p.name}</div>
                    <div className="text-[10px] text-zinc-400 leading-tight">{p.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Positioning & Scale */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Gauges Placement */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1.5">
                Cluster Position
              </label>
              <div className="flex flex-col gap-1">
                {(
                  [
                    ['bottom-right', 'Bottom Right'],
                    ['bottom-center', 'Bottom Center'],
                    ['bottom-left', 'Bottom Left'],
                  ] as [GaugePosition, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => update({ gaugePosition: val, preset: 'standard' })}
                    className={`px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      config.gaugePosition === val
                        ? 'border-amber-400/70 bg-amber-400/15 text-white font-medium'
                        : 'border-white/10 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* MiniMap Placement */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1.5">
                MiniMap Position
              </label>
              <div className="flex flex-col gap-1">
                {(
                  [
                    ['bottom-left', 'Bottom Left'],
                    ['top-left', 'Top Left'],
                    ['hidden', 'Hidden'],
                  ] as [MiniMapPosition, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => update({ miniMapPosition: val })}
                    className={`px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      config.miniMapPosition === val
                        ? 'border-amber-400/70 bg-amber-400/15 text-white font-medium'
                        : 'border-white/10 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scale */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1.5">
                HUD Scale
              </label>
              <div className="flex flex-col gap-1">
                {(
                  [
                    ['compact', 'Compact (85%)'],
                    ['standard', 'Standard (100%)'],
                    ['large', 'Large (115%)'],
                  ] as [HudScale, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => update({ scale: val })}
                    className={`px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      config.scale === val
                        ? 'border-amber-400/70 bg-amber-400/15 text-white font-medium'
                        : 'border-white/10 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Theme & Measurement Units */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            {/* Visual Color Theme */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-2 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>Gauge Color Theme</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'veglia', name: 'Veglia Amber', dot: '#f59e0b' },
                  { id: 'scuderia', name: 'Scuderia Red', dot: '#ef4444' },
                  { id: 'giallo', name: 'Giallo Yellow', dot: '#facc15' },
                  { id: 'monochrome', name: 'Ice White', dot: '#38bdf8' },
                ].map((th) => {
                  const active = config.theme === th.id;
                  return (
                    <button
                      key={th.id}
                      onClick={() => update({ theme: th.id as HudTheme })}
                      className={`flex items-center gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-white/30 bg-zinc-800 text-white font-semibold'
                          : 'border-white/10 bg-zinc-900/60 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: th.dot }}
                      />
                      <span className="truncate">{th.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Measurement Units */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-2 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-amber-400" />
                <span>Measurement Units</span>
              </label>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Speed</span>
                  <div className="flex items-center gap-1 p-0.5 bg-zinc-900 border border-white/10 rounded-lg font-mono-tech">
                    {(['kmh', 'mph'] as SpeedUnit[]).map((u) => (
                      <button
                        key={u}
                        onClick={() => update({ speedUnit: u })}
                        className={`px-3 py-1 rounded-md uppercase transition-colors cursor-pointer ${
                          config.speedUnit === u
                            ? 'bg-amber-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Turbo Pressure</span>
                  <div className="flex items-center gap-1 p-0.5 bg-zinc-900 border border-white/10 rounded-lg font-mono-tech">
                    {(['bar', 'psi'] as PressureUnit[]).map((u) => (
                      <button
                        key={u}
                        onClick={() => update({ pressureUnit: u })}
                        className={`px-3 py-1 rounded-md uppercase transition-colors cursor-pointer ${
                          config.pressureUnit === u
                            ? 'bg-amber-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Temperature</span>
                  <div className="flex items-center gap-1 p-0.5 bg-zinc-900 border border-white/10 rounded-lg font-mono-tech">
                    {(['c', 'f'] as TempUnit[]).map((u) => (
                      <button
                        key={u}
                        onClick={() => update({ tempUnit: u })}
                        className={`px-3 py-1 rounded-md uppercase transition-colors cursor-pointer ${
                          config.tempUnit === u
                            ? 'bg-amber-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        °{u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Individual Working Gauge & Widget Toggles */}
          <div className="pt-2 border-t border-white/10">
            <label className="block text-[11px] font-semibold text-zinc-400 mb-2">
              Instrument &amp; Component Toggles
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { key: 'showSpeedometer', label: 'Analog Speedometer (0..360)', desc: 'Large Veglia dial with needle' },
                { key: 'showTachometer', label: 'Analog Tachometer (0..8000)', desc: 'Large Veglia RPM & gear dial' },
                { key: 'showAuxGauges', label: 'Auxiliary Gauges Pod', desc: 'Boost, Oil P, Water T, Fuel' },
                { key: 'showGForce', label: '2D G-Force Friction Circle', desc: 'Skidpad 1.01g vector bubble' },
                { key: 'showPedals', label: 'Pedal Input Bars', desc: 'Live throttle and brake meters' },
                { key: 'showShiftLights', label: '5-LED Shift Light Strip', desc: 'Progressive 6200-7550 RPM bar' },
                { key: 'showMiniMap', label: 'Course MiniMap', desc: '8.1 km live track & car dot' },
                { key: 'showPaceCallouts', label: 'Pace Corner Notes', desc: 'Upcoming hairpins & junctions' },
                { key: 'showSectorSplits', label: 'Sector 1 & 2 Deltas', desc: 'Personal-best +/- time splits' },
                { key: 'showTopBar', label: 'Top Telemetry Bar', desc: 'Timer, distance, & solar cycle' },
              ].map((item) => {
                const k = item.key as keyof HudConfig;
                const checked = Boolean(config[k]);
                return (
                  <button
                    key={item.key}
                    onClick={() => update({ [k]: !checked } as Partial<HudConfig>)}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      checked
                        ? 'border-white/20 bg-zinc-900/90 text-white'
                        : 'border-white/5 bg-zinc-950/40 text-zinc-500'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded mt-0.5 flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-amber-400 border-amber-400 text-zinc-950'
                          : 'border-zinc-700 bg-zinc-900'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs leading-tight">{item.label}</div>
                      <div className="text-[10px] text-zinc-400 leading-tight mt-0.5">{item.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-white/10 bg-zinc-900/60">
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-zinc-500 font-mono-tech hidden sm:inline">
              Saved automatically
            </span>
            <button
              onClick={onClose}
              className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Done (U)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
