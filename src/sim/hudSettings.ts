export type GaugePosition = 'bottom-right' | 'bottom-center' | 'bottom-left';
export type MiniMapPosition = 'bottom-left' | 'top-left' | 'hidden';
export type SpeedUnit = 'kmh' | 'mph';
export type PressureUnit = 'bar' | 'psi';
export type TempUnit = 'c' | 'f';
export type HudTheme = 'veglia' | 'scuderia' | 'giallo' | 'monochrome';
export type HudScale = 'compact' | 'standard' | 'large';
export type HudPreset = 'standard' | 'race-center' | 'minimal' | 'full-telemetry';

export interface HudConfig {
  preset: HudPreset;
  gaugePosition: GaugePosition;
  miniMapPosition: MiniMapPosition;
  scale: HudScale;
  theme: HudTheme;
  speedUnit: SpeedUnit;
  pressureUnit: PressureUnit;
  tempUnit: TempUnit;

  // Individual Gauge & Widget Toggles
  showSpeedometer: boolean;
  showTachometer: boolean;
  showAuxGauges: boolean; // Boost, Oil Pressure, Coolant Temp, Fuel Level
  showGForce: boolean;
  showPedals: boolean;
  showShiftLights: boolean;
  showMiniMap: boolean;
  showPaceCallouts: boolean;
  showSectorSplits: boolean;
  showTopBar: boolean;
}

export const DEFAULT_HUD_CONFIG: HudConfig = {
  preset: 'standard',
  gaugePosition: 'bottom-right',
  miniMapPosition: 'bottom-left',
  scale: 'standard',
  theme: 'veglia',
  speedUnit: 'kmh',
  pressureUnit: 'bar',
  tempUnit: 'c',

  showSpeedometer: true,
  showTachometer: true,
  showAuxGauges: true,
  showGForce: true,
  showPedals: true,
  showShiftLights: true,
  showMiniMap: true,
  showPaceCallouts: true,
  showSectorSplits: true,
  showTopBar: true,
};

export const PRESET_CONFIGS: Record<HudPreset, Partial<HudConfig>> = {
  standard: {
    preset: 'standard',
    gaugePosition: 'bottom-right',
    miniMapPosition: 'bottom-left',
    scale: 'standard',
    showSpeedometer: true,
    showTachometer: true,
    showAuxGauges: true,
    showGForce: true,
    showPedals: true,
    showShiftLights: true,
    showMiniMap: true,
    showPaceCallouts: true,
    showSectorSplits: true,
    showTopBar: true,
  },
  'race-center': {
    preset: 'race-center',
    gaugePosition: 'bottom-center',
    miniMapPosition: 'bottom-left',
    scale: 'standard',
    showSpeedometer: true,
    showTachometer: true,
    showAuxGauges: false,
    showGForce: true,
    showPedals: true,
    showShiftLights: true,
    showMiniMap: true,
    showPaceCallouts: true,
    showSectorSplits: true,
    showTopBar: true,
  },
  minimal: {
    preset: 'minimal',
    gaugePosition: 'bottom-right',
    miniMapPosition: 'hidden',
    scale: 'compact',
    showSpeedometer: false,
    showTachometer: true,
    showAuxGauges: false,
    showGForce: false,
    showPedals: false,
    showShiftLights: true,
    showMiniMap: false,
    showPaceCallouts: true,
    showSectorSplits: false,
    showTopBar: true,
  },
  'full-telemetry': {
    preset: 'full-telemetry',
    gaugePosition: 'bottom-right',
    miniMapPosition: 'bottom-left',
    scale: 'standard',
    showSpeedometer: true,
    showTachometer: true,
    showAuxGauges: true,
    showGForce: true,
    showPedals: true,
    showShiftLights: true,
    showMiniMap: true,
    showPaceCallouts: true,
    showSectorSplits: true,
    showTopBar: true,
  },
};

const HUD_STORAGE_KEY = 'rosso_touge_f40_hud_v3';

export function loadHudConfig(): HudConfig {
  try {
    const raw = localStorage.getItem(HUD_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HUD_CONFIG };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_HUD_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_HUD_CONFIG };
  }
}

export function saveHudConfig(cfg: HudConfig): void {
  try {
    localStorage.setItem(HUD_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota issues
  }
}

export function resetHudConfig(): HudConfig {
  try {
    localStorage.removeItem(HUD_STORAGE_KEY);
  } catch {}
  return { ...DEFAULT_HUD_CONFIG };
}
