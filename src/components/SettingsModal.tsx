import React from 'react';
import { Gamepad2, Keyboard, RotateCcw, Sliders, X } from 'lucide-react';
import type { InputSettings } from '../sim/inputSettings';

interface SettingsModalProps {
  settings: InputSettings;
  onChange: (next: InputSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = (patch: Partial<InputSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const handleReset = () => {
    onChange({
      steeringSensitivity: 1.0,
      stickDeadzone: 0.06,
      steeringSmoothing: 0.15,
      ffbIntensity: 80,
      triggerCurve: 'progressive',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 pointer-events-auto">
      <div className="relative w-full max-w-lg max-h-[90vh] bg-[#0c0e14] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-none">
                Controls &amp; Sensitivity Settings
              </h2>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Fine-tune keyboard and DualSense controller response curves
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-xs">
          {/* 1. Controller & Steering Sensitivity */}
          <div className="space-y-4">
            <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
              <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Controller &amp; Steering Response</span>
            </div>

            {/* Steering Sensitivity */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-zinc-300">
                <span>Steering Sensitivity</span>
                <span className="font-mono-tech tabular-nums text-amber-400 font-semibold">
                  {settings.steeringSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.5"
                step="0.05"
                value={settings.steeringSensitivity}
                onChange={(e) => update({ steeringSensitivity: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-zinc-500 font-mono-tech">
                <span>0.5x (Stable)</span>
                <span>1.0x (Balanced)</span>
                <span>2.5x (Aggressive)</span>
              </div>
            </div>

            {/* Stick Deadzone */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-zinc-300">
                <span>Left Stick Deadzone</span>
                <span className="font-mono-tech tabular-nums text-amber-400 font-semibold">
                  {Math.round(settings.stickDeadzone * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.25"
                step="0.01"
                value={settings.stickDeadzone}
                onChange={(e) => update({ stickDeadzone: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-zinc-500 font-mono-tech">
                <span>0% (Direct)</span>
                <span>10% (Standard)</span>
                <span>25% (Wide)</span>
              </div>
            </div>

            {/* Steering Smoothing */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-zinc-300">
                <span>Steering Smoothing &amp; Damping</span>
                <span className="font-mono-tech tabular-nums text-amber-400 font-semibold">
                  {Math.round(settings.steeringSmoothing * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.4"
                step="0.02"
                value={settings.steeringSmoothing}
                onChange={(e) => update({ steeringSmoothing: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-zinc-500 font-mono-tech">
                <span>Responsive</span>
                <span>Balanced</span>
                <span>Cinematic Smooth</span>
              </div>
            </div>

            {/* Force Feedback / Haptics */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-zinc-300">
                <span>Controller Vibration / Haptic Intensity</span>
                <span className="font-mono-tech tabular-nums text-amber-400 font-semibold">
                  {Math.round(settings.ffbIntensity)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={settings.ffbIntensity}
                onChange={(e) => update({ ffbIntensity: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          {/* 2. Keyboard & Controller Bindings Reference */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-amber-400" />
              <span>Control Mappings Reference</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-2.5 space-y-1">
                <div className="font-semibold text-white">Keyboard Drive</div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Steer</span>
                  <span className="font-mono-tech text-zinc-200">A / D</span>
                </div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Gas / Brake</span>
                  <span className="font-mono-tech text-zinc-200">W / S</span>
                </div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Shift Up / Down</span>
                  <span className="font-mono-tech text-zinc-200">E / Q</span>
                </div>
              </div>

              <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-2.5 space-y-1">
                <div className="font-semibold text-white">Controller (PS5)</div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Steer</span>
                  <span className="font-mono-tech text-zinc-200">Left Stick</span>
                </div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Pedals</span>
                  <span className="font-mono-tech text-zinc-200">R2 / L2</span>
                </div>
                <div className="text-zinc-400 flex justify-between">
                  <span>Shift / POV</span>
                  <span className="font-mono-tech text-zinc-200">R1/L1 · △</span>
                </div>
              </div>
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
          <button
            onClick={onClose}
            className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
