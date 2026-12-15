import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Gamepad2,
  Gauge,
  RotateCcw,
  Sliders,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CameraPov,
  LoadStatus,
  ResolutionTier,
  TougeEngine,
} from './engine/TougeEngine';
import type { F40Telemetry } from './sim/f40Physics';
import type { SolarPhaseInfo } from './engine/skyAndLighting';
import { F40_SPECS } from './sim/f40Specs';
import { TachometerHud } from './components/TachometerHud';
import { CourseMiniMap } from './components/CourseMiniMap';
import { HudConfig, loadHudConfig, saveHudConfig } from './sim/hudSettings';
import { HudCustomizerModal } from './components/HudCustomizerModal';
import { InputSettings, loadInputSettings, saveInputSettings } from './sim/inputSettings';
import { SettingsModal } from './components/SettingsModal';

interface BestRecord {
  bestTimeSec: number;
  topSpeedKmh: number;
  peakLateralG: number;
  bestSector1Sec?: number | null;
  bestSector2Sec?: number | null;
}

const STORAGE_BEST_KEY = 'rosso_touge_f40_best_v2';
const LEGACY_BEST_KEY = 'rosso_touge_f40_best_v1';

function loadBestRecord(): BestRecord | null {
  try {
    const raw = localStorage.getItem(STORAGE_BEST_KEY) ?? localStorage.getItem(LEGACY_BEST_KEY);
    return raw ? (JSON.parse(raw) as BestRecord) : null;
  } catch {
    return null;
  }
}

function saveBestRecord(rec: BestRecord) {
  try {
    localStorage.setItem(STORAGE_BEST_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}

function formatRunTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const ms = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TougeEngine | null>(null);

  const [loadStatus, setLoadStatus] = useState<LoadStatus>({
    phase: 'f40',
    progress: 0,
    message: 'Initializing 3D renderer...',
  });
  const [contextLost, setContextLost] = useState(false);
  const [drivingStarted, setDrivingStarted] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pov, setPov] = useState<CameraPov>('chase');
  const [resolution, setResolution] = useState<ResolutionTier>('1440p');
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const [gamepadLabel, setGamepadLabel] = useState<string | null>(null);
  const [bestRecord, setBestRecord] = useState<BestRecord | null>(() => loadBestRecord());
  const [hudConfig, setHudConfig] = useState<HudConfig>(() => loadHudConfig());
  const [hudModalOpen, setHudModalOpen] = useState(false);
  const [inputSettings, setInputSettings] = useState<InputSettings>(() => loadInputSettings());
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  useEffect(() => {
    engineRef.current?.setInputSettings(inputSettings);
    saveInputSettings(inputSettings);
  }, [inputSettings]);

  const [telemetry, setTelemetry] = useState<F40Telemetry | null>(null);
  const [solar, setSolar] = useState<SolarPhaseInfo>({
    normalizedTime: 0.02,
    label: 'Day',
    nightFactor: 0,
    sunElevationDeg: 44,
  });

  const recordedFinishRef = useRef(false);
  const readyRef = useRef(false);

  useEffect(() => {
    readyRef.current = loadStatus.phase === 'ready';
  }, [loadStatus.phase]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new TougeEngine(container, {
      onLoadStatus: (status) => setLoadStatus(status),
      onContextLost: (lost) => setContextLost(lost),
      onPovChange: (next) => setPov(next),
      onGamepadChange: (connected, label) => {
        setGamepadConnected(connected);
        setGamepadLabel(label);
      },
      onRequestStart: () => {
        if (!readyRef.current) return;
        engine.setDrivingActive(true);
        setDrivingStarted(true);
      },
      onRequestMenu: () => {
        recordedFinishRef.current = false;
        engine.setDrivingActive(false);
        engine.restartRun();
        setDrivingStarted(false);
        setHudHidden(false);
      },
      onTelemetry: (tel, sol) => {
        setTelemetry(tel);
        setSolar(sol);
      },
    });
    engineRef.current = engine;
    engine.startLoop();
    engine.loadAllAssets();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Save best run & sector splits when crossing finish gantry
  useEffect(() => {
    if (telemetry?.finished && !recordedFinishRef.current) {
      recordedFinishRef.current = true;
      const existing = loadBestRecord();
      const s1 = telemetry.sector1Sec;
      const s2 = telemetry.sector2Sec;
      const bestS1 =
        s1 !== null
          ? existing?.bestSector1Sec != null
            ? Math.min(existing.bestSector1Sec, s1)
            : s1
          : existing?.bestSector1Sec ?? null;
      const bestS2 =
        s2 !== null
          ? existing?.bestSector2Sec != null
            ? Math.min(existing.bestSector2Sec, s2)
            : s2
          : existing?.bestSector2Sec ?? null;

      const next: BestRecord = {
        bestTimeSec:
          existing && existing.bestTimeSec < telemetry.elapsedSec
            ? existing.bestTimeSec
            : telemetry.elapsedSec,
        topSpeedKmh: Math.max(existing?.topSpeedKmh ?? 0, telemetry.topSpeedKmh),
        peakLateralG: Math.max(existing?.peakLateralG ?? 0, telemetry.peakLateralG),
        bestSector1Sec: bestS1,
        bestSector2Sec: bestS2,
      };
      saveBestRecord(next);
      setBestRecord(next);
    } else if (telemetry && !telemetry.finished) {
      recordedFinishRef.current = false;
    }
  }, [telemetry]);

  // Global HUD visibility (H) & HUD Customizer (U) keyboard listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyU') {
        setHudModalOpen((prev) => !prev);
        return;
      }
      if (hudModalOpen && e.code === 'Escape') {
        setHudModalOpen(false);
        e.stopPropagation();
        return;
      }
      if (!drivingStarted) return;
      if (e.code === 'KeyH') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drivingStarted, hudModalOpen]);

  const handleUpdateHudConfig = (next: HudConfig) => {
    setHudConfig(next);
    saveHudConfig(next);
  };

  const handleStartDrive = () => {
    const eng = engineRef.current;
    if (!eng || loadStatus.phase !== 'ready') return;
    eng.setDrivingActive(true);
    setDrivingStarted(true);
  };

  const handleReturnToMenu = () => {
    const eng = engineRef.current;
    if (!eng) return;
    recordedFinishRef.current = false;
    eng.setDrivingActive(false);
    eng.restartRun();
    setDrivingStarted(false);
    setHudHidden(false);
  };

  const handleTogglePov = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.togglePov();
  };

  const handleResolutionChange = (tier: ResolutionTier) => {
    setResolution(tier);
    engineRef.current?.applyResolutionTier(tier);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.audio.setMuted(next);
  };

  const handleRestart = () => {
    recordedFinishRef.current = false;
    engineRef.current?.restartRun();
  };

  const totalKm = engineRef.current ? engineRef.current.track.runLength / 1000 : 8.1;
  const distKm = telemetry ? telemetry.trackS / 1000 : 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090A0D]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* WebGL Context Loss Recovery */}
      {contextLost && (
        <div className="absolute inset-0 z-50 bg-[#090A0D]/95 flex flex-col items-center justify-center p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-white mb-2">
            Graphics Context Interrupted
          </h2>
          <p className="text-sm text-zinc-400 max-w-md mb-4">
            The browser reset the 3D GPU context. Reload to restore the Ferrari F40 touge session.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            Reload Session
          </button>
        </div>
      )}

      {/* Pre-Drive Ridge Showroom & Asset Preloader Overlay */}
      {!drivingStarted && (
        <div className="absolute inset-0 z-30 flex items-end md:items-center justify-start p-6 md:p-12 pointer-events-none bg-gradient-to-r from-black/82 via-black/45 to-transparent">
          <div className="pointer-events-auto max-w-xl w-full bg-[#0a0c10]/90 border border-white/10 rounded-2xl p-7">
            <div className="flex items-center gap-2.5 text-xs text-amber-400 font-medium tracking-wide mb-2">
              <span>1987 Tipo F120A</span>
              <span aria-hidden="true">·</span>
              <span>{totalKm.toFixed(1)} km Touge &amp; Highway</span>
              <span aria-hidden="true">·</span>
              <span>5-Speed Manual Only</span>
            </div>

            <h1
              className="font-display text-4xl md:text-5xl font-bold text-white tracking-tight leading-tight mb-3"
              style={{ textWrap: 'balance' }}
            >
              Rosso Touge F40
            </h1>

            <p className="text-sm text-zinc-300 leading-relaxed mb-6">
              Push the Liberty Walk Ferrari F40 flat-out from forested mountain switchbacks down to a 4-lane valley highway and up the bamboo touge—calibrated to real human road-test data, 20-minute Day-to-Night lighting, and wide-angle speed optics.
            </p>

            {/* Real Human-Tested Spec Grid */}
            <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-white/10 mb-6">
              <div>
                <div className="text-[11px] text-zinc-400">Twin-Turbo V8</div>
                <div className="font-display tabular-nums text-lg font-semibold text-white">
                  {F40_SPECS.peakPowerHp} hp
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tech">426 lb-ft · 1.1 bar</div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Euro Kerb Weight</div>
                <div className="font-display tabular-nums text-lg font-semibold text-white">
                  {F40_SPECS.massKg} kg
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tech">42% F / 58% R</div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Skidpad / Gears</div>
                <div className="font-display tabular-nums text-lg font-semibold text-white">
                  {F40_SPECS.skidpadMaxG} g
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tech">5-Spd Gated Manual</div>
              </div>
            </div>

            {/* Manual Keybindings & PS5 DualSense Summary */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-zinc-300 mb-4">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Drive / Steer</span>
                <span className="font-mono-tech text-zinc-100">W A S D / Arrows</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Shift Up / Down</span>
                <span className="font-mono-tech text-zinc-100">E / Q · Shift / Ctrl</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">1st / 3rd POV</span>
                <span className="font-mono-tech text-zinc-100">C Key</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Handbrake / Reset</span>
                <span className="font-mono-tech text-zinc-100">Space / R Key</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-2.5 px-3 bg-zinc-900/80 border border-white/10 rounded-lg text-[11px] text-zinc-300 mb-6">
              <span className="flex items-center gap-2 text-zinc-200 font-medium shrink-0">
                <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />
                <span>{gamepadConnected ? 'PS5 DualSense Connected' : 'PS5 DualSense Ready'}</span>
              </span>
              <span className="font-mono-tech text-zinc-400 truncate" title={gamepadLabel ?? undefined}>
                R2/L2 Pedals · L-Stick · R1/L1 Shift · △ POV
              </span>
            </div>

            {/* Loading Progress or Start CTA */}
            {loadStatus.phase !== 'ready' ? (
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-300 mb-2">
                  <span>{loadStatus.message}</span>
                  <span className="font-mono-tech tabular-nums text-amber-400">
                    {Math.round(loadStatus.progress * 100)}%
                  </span>
                </div>
                <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      loadStatus.phase === 'error' ? 'bg-red-500' : 'bg-red-600'
                    }`}
                    style={{ width: `${Math.max(4, loadStatus.progress * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={handleStartDrive}
                  className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Drive Touge
                </button>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setHudModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Customize Gauges & HUD (U)"
                  >
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>HUD Studio</span>
                  </button>
                  <button
                    onClick={() => setSettingsModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Controller & Keyboard Sensitivity"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>Controls</span>
                  </button>
                  <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-white/10 rounded-lg">
                    {(['chase', 'cockpit'] as CameraPov[]).map((cam) => (
                      <button
                        key={cam}
                        onClick={() => engineRef.current?.setPov(cam)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          pov === cam
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cam === 'chase' ? 'Chase' : 'Cockpit'}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-white/10 rounded-lg">
                    {(['1080p', '1440p', '4k'] as ResolutionTier[]).map((tier) => (
                      <button
                        key={tier}
                        onClick={() => handleResolutionChange(tier)}
                        className={`px-3 py-1.5 text-xs font-mono-tech uppercase rounded-md transition-colors cursor-pointer ${
                          resolution === tier
                            ? 'bg-zinc-100 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {bestRecord && (
              <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 font-mono-tech tabular-nums">
                <span>Best Run: {formatRunTime(bestRecord.bestTimeSec)}</span>
                <span aria-hidden="true">·</span>
                <span>Top: {Math.round(bestRecord.topSpeedKmh)} km/h</span>
                <span aria-hidden="true">·</span>
                <span>Peak: {bestRecord.peakLateralG.toFixed(2)} g</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Driving HUD */}
      {drivingStarted && telemetry && (
        <>
          {/* Minimal 3-Zone Top Bar */}
          {/* Minimal 3-Zone Top Bar */}
          {!hudHidden && hudConfig.showTopBar && (
            <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-6 px-5 py-3 bg-gradient-to-b from-black/75 via-black/40 to-transparent pointer-events-none">
              <div className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
                Rosso Touge F40
              </div>

              {/* Center Progress, Solar Phase & Run Timer */}
              <div className="flex items-center gap-4 text-xs text-zinc-200 pointer-events-auto">
                <span className="font-mono-tech tabular-nums whitespace-nowrap">
                  {hudConfig.speedUnit === 'mph'
                    ? `${(distKm * 0.621371).toFixed(2)} / ${(totalKm * 0.621371).toFixed(1)} mi`
                    : `${distKm.toFixed(2)} / ${totalKm.toFixed(1)} km`}
                </span>
                <span aria-hidden="true" className="text-zinc-500">
                  ·
                </span>
                <span className="text-amber-300 font-medium whitespace-nowrap">
                  {solar.label}
                </span>
                <span aria-hidden="true" className="text-zinc-500">
                  ·
                </span>
                <span className="font-display tabular-nums text-base font-bold text-white whitespace-nowrap">
                  {formatRunTime(telemetry.elapsedSec)}
                </span>
                {hudConfig.showSectorSplits && telemetry.sector2Sec !== null && bestRecord?.bestSector2Sec != null && (
                  <span
                    className={`hidden md:inline font-mono-tech tabular-nums whitespace-nowrap ${
                      telemetry.sector2Sec <= bestRecord.bestSector2Sec
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    S2 {telemetry.sector2Sec <= bestRecord.bestSector2Sec ? '-' : '+'}
                    {Math.abs(telemetry.sector2Sec - bestRecord.bestSector2Sec).toFixed(2)}s
                  </span>
                )}
                {hudConfig.showSectorSplits &&
                  telemetry.sector2Sec === null &&
                  telemetry.sector1Sec !== null &&
                  bestRecord?.bestSector1Sec != null && (
                    <span
                      className={`hidden md:inline font-mono-tech tabular-nums whitespace-nowrap ${
                        telemetry.sector1Sec <= bestRecord.bestSector1Sec
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      S1 {telemetry.sector1Sec <= bestRecord.bestSector1Sec ? '-' : '+'}
                      {Math.abs(telemetry.sector1Sec - bestRecord.bestSector1Sec).toFixed(2)}s
                    </span>
                  )}
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-2 pointer-events-auto shrink-0">
                <button
                  onClick={() => setHudModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
                  title="Customize HUD & Gauges (U)"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden md:inline">HUD</span>
                </button>

                <button
                  onClick={() => setSettingsModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
                  title="Controller & Keyboard Settings"
                >
                  <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden md:inline">Controls</span>
                </button>

                <button
                  onClick={handleReturnToMenu}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
                  title="Main Menu (Esc / Options)"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Menu</span>
                </button>

                <button
                  onClick={handleTogglePov}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
                  title="Switch Camera (C / △)"
                >
                  <Video className="w-3.5 h-3.5 text-amber-400" />
                  <span>{pov === 'chase' ? 'Wide Chase' : 'Cockpit 1st'}</span>
                </button>

                <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-[#0a0c10]/85 border border-white/10 rounded-lg">
                  {(['1080p', '1440p', '4k'] as ResolutionTier[]).map((tier) => (
                    <button
                      key={tier}
                      onClick={() => handleResolutionChange(tier)}
                      className={`px-2 py-1 text-[11px] font-mono-tech uppercase rounded-md transition-colors cursor-pointer ${
                        resolution === tier
                          ? 'bg-red-600 text-white font-semibold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleToggleMute}
                  className="p-2 bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-200 transition-colors cursor-pointer"
                  title="Toggle Engine Audio"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={handleRestart}
                  className="p-2 bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-200 transition-colors cursor-pointer"
                  title="Restart Touge Run (R)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setHudHidden(true)}
                  className="p-2 bg-[#0a0c10]/85 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-200 transition-colors cursor-pointer"
                  title="Hide HUD (H)"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </header>
          )}

          {/* Grey half-transparent button in top right corner when HUD is hidden */}
          {hudHidden && (
            <button
              onClick={() => setHudHidden(false)}
              className="absolute top-4 right-4 z-40 flex items-center gap-2 px-4 py-2 text-xs bg-zinc-800/60 hover:bg-zinc-700/80 backdrop-blur-md border border-white/15 rounded-xl text-zinc-200 transition-all cursor-pointer shadow-xl"
              title="Show All HUD & Gauges (H)"
            >
              <Eye className="w-4 h-4 text-amber-400" />
              <span>Show HUD</span>
            </button>
          )}

          {/* Course MiniMap & Pace Callout */}
          {!hudHidden && engineRef.current && (
            <div
              className={`fixed z-20 ${
                hudConfig.miniMapPosition === 'top-left' ? 'top-16 left-5' : 'bottom-5 left-5'
              }`}
            >
              <CourseMiniMap
                track={engineRef.current.track}
                telemetry={telemetry}
                isGamepad={gamepadConnected}
                config={hudConfig}
              />
            </div>
          )}

          {/* Dual Speedometer & Tachometer Cluster */}
          {!hudHidden && (
            <TachometerHud telemetry={telemetry} config={hudConfig} />
          )}

          {/* Finish Gantry Results Overlay */}
          {telemetry.finished && (
            <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-black/65">
              <div className="bg-[#0a0c10]/95 border border-white/15 rounded-2xl p-7 max-w-md w-full">
                <div className="flex items-center gap-2 text-xs text-amber-400 font-medium mb-1">
                  <Gauge className="w-4 h-4" />
                  <span>Touge Finish Gantry</span>
                </div>
                <h2 className="font-display text-3xl font-bold text-white mb-5">
                  Run Complete
                </h2>

                <div className="grid grid-cols-2 gap-4 py-4 border-y border-white/10 mb-5">
                  <div>
                    <div className="text-xs text-zinc-400">Elapsed Time</div>
                    <div className="font-display tabular-nums text-2xl font-bold text-white">
                      {formatRunTime(telemetry.elapsedSec)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-400">Personal Best</div>
                    <div className="font-display tabular-nums text-2xl font-bold text-amber-400">
                      {bestRecord ? formatRunTime(bestRecord.bestTimeSec) : formatRunTime(telemetry.elapsedSec)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-400">Top Speed</div>
                    <div className="font-mono-tech tabular-nums text-lg font-semibold text-zinc-100">
                      {Math.round(telemetry.topSpeedKmh)} km/h
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-400">Peak Lateral G</div>
                    <div className="font-mono-tech tabular-nums text-lg font-semibold text-zinc-100">
                      {telemetry.peakLateralG.toFixed(2)} g
                    </div>
                  </div>
                </div>

                {(telemetry.sector1Sec !== null || telemetry.sector2Sec !== null) && (
                  <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono-tech tabular-nums mb-6">
                    {telemetry.sector1Sec !== null && (
                      <span>S1: {formatRunTime(telemetry.sector1Sec)}</span>
                    )}
                    <span aria-hidden="true">·</span>
                    {telemetry.sector2Sec !== null && (
                      <span>S2: {formatRunTime(telemetry.sector2Sec)}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={handleRestart}
                    className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Drive Again (R)
                  </button>
                  <button
                    onClick={handleTogglePov}
                    className="py-2.5 px-3.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    POV
                  </button>
                  <button
                    onClick={handleReturnToMenu}
                    className="py-2.5 px-3.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* HUD Customizer Modal */}
      {hudModalOpen && (
        <HudCustomizerModal
          config={hudConfig}
          onChange={handleUpdateHudConfig}
          onClose={() => setHudModalOpen(false)}
        />
      )}

      {/* Controls & Sensitivity Settings Modal */}
      {settingsModalOpen && (
        <SettingsModal
          settings={inputSettings}
          onChange={(next) => setInputSettings(next)}
          onClose={() => setSettingsModalOpen(false)}
        />
      )}
    </div>
  );
}
