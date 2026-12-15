export interface InputSettings {
  steeringSensitivity: number; // 0.5 to 2.5 (default 1.0)
  stickDeadzone: number;       // 0.0 to 0.3 (default 0.06)
  steeringSmoothing: number;   // 0.05 to 0.5 (default 0.15)
  ffbIntensity: number;        // 0 to 100 (default 80)
  triggerCurve: 'linear' | 'progressive';
}

export const DEFAULT_INPUT_SETTINGS: InputSettings = {
  steeringSensitivity: 1.0,
  stickDeadzone: 0.06,
  steeringSmoothing: 0.15,
  ffbIntensity: 80,
  triggerCurve: 'progressive',
};

const SETTINGS_STORAGE_KEY = 'rosso_touge_f40_input_settings_v1';

export function loadInputSettings(): InputSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INPUT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_INPUT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_INPUT_SETTINGS };
  }
}

export function saveInputSettings(settings: InputSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
