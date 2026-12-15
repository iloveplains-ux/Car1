export interface TorquePoint {
  rpm: number;
  baseNm: number;   // Off-boost NA 2.9L V8 torque
  fullBoostNm: number; // Peak 1.1 bar twin-IHI boosted torque
}

/**
 * Published Ferrari F40 human road-test & homologation specifications
 * (Car and Driver, Road & Track, Ferrari Tipo F120A specification).
 */
export const F40_SPECS = {
  name: 'Ferrari F40 (LB-Works)',
  engineCode: 'Tipo F120A 2.9L Twin-Turbo V8',
  displacementCc: 2936,
  massKg: 1254, // Euro kerb weight (dry 1,100 kg + fluids/fuel)
  frontWeightBias: 0.42, // 42% front / 58% rear mid-engine balance
  rearWeightBias: 0.58,
  wheelbaseM: 2.45,
  frontTrackM: 1.594,
  rearTrackM: 1.606,
  cgHeightM: 0.44,
  lengthM: 4.358,
  widthM: 1.97,
  heightM: 1.124,
  wheelRadiusM: 0.333, // 335/35 ZR17 rear rolling radius

  // Aerodynamics (wind tunnel & coast-down measurements)
  dragCoeff: 0.34,
  frontalAreaM2: 1.86,
  airDensity: 1.225,
  downforceCoeff: 0.32, // Rear wing & underbody high-speed downforce

  // Powertrain
  peakPowerHp: 471,
  peakPowerRpm: 7000,
  peakTorqueNm: 577,
  peakTorqueRpm: 4000,
  idleRpm: 950,
  redlineRpm: 7750,
  revLimiterCutRpm: 7850,
  maxBoostBar: 1.1, // 1.1 bar (~16 psi) twin IHI turbos
  drivetrainEfficiency: 0.89,

  // Exact 5-speed gated manual transaxle ratios
  gearRatios: [2.77, 1.71, 1.23, 0.96, 0.77] as const,
  reverseRatio: -2.52,
  finalDrive: 2.9,

  // Real human road-test adhesion & braking benchmarks
  skidpadMaxG: 1.01, // Car & Driver / Road & Track tested ~1.01g
  maxBrakeG: 1.02, // 70-0 mph in ~165 ft (non-ABS Brembo iron discs)
  rollingResistanceCoeff: 0.015,
} as const;

/**
 * Calibrated Tipo F120A torque curve separating naturally aspirated 2.9L V8
 * base torque from the twin IHI turbo boost surge (severe lag below 3,400 rpm,
 * violent "electrocuted bull" onset between 3,600 and 4,200 rpm).
 */
export const F40_TORQUE_CURVE: TorquePoint[] = [
  { rpm: 950, baseNm: 155, fullBoostNm: 165 },
  { rpm: 1500, baseNm: 182, fullBoostNm: 198 },
  { rpm: 2000, baseNm: 205, fullBoostNm: 235 },
  { rpm: 2500, baseNm: 222, fullBoostNm: 280 },
  { rpm: 3000, baseNm: 238, fullBoostNm: 345 },
  { rpm: 3500, baseNm: 248, fullBoostNm: 465 },
  { rpm: 4000, baseNm: 255, fullBoostNm: 577 }, // Peak torque 577 Nm (426 lb-ft)
  { rpm: 4500, baseNm: 256, fullBoostNm: 568 },
  { rpm: 5000, baseNm: 254, fullBoostNm: 556 },
  { rpm: 5500, baseNm: 250, fullBoostNm: 540 },
  { rpm: 6000, baseNm: 244, fullBoostNm: 522 },
  { rpm: 6500, baseNm: 236, fullBoostNm: 502 },
  { rpm: 7000, baseNm: 226, fullBoostNm: 479 }, // 471 hp @ 7,000 rpm
  { rpm: 7500, baseNm: 212, fullBoostNm: 446 },
  { rpm: 7750, baseNm: 198, fullBoostNm: 418 },
  { rpm: 8000, baseNm: 160, fullBoostNm: 320 },
];

export function sampleTorqueCurve(rpm: number): { baseNm: number; fullBoostNm: number; targetSpool: number } {
  const clamped = Math.max(900, Math.min(8000, rpm));
  for (let i = 0; i < F40_TORQUE_CURVE.length - 1; i++) {
    const a = F40_TORQUE_CURVE[i];
    const b = F40_TORQUE_CURVE[i + 1];
    if (clamped >= a.rpm && clamped <= b.rpm) {
      const t = (clamped - a.rpm) / (b.rpm - a.rpm);
      const baseNm = a.baseNm + (b.baseNm - a.baseNm) * t;
      const fullBoostNm = a.fullBoostNm + (b.fullBoostNm - a.fullBoostNm) * t;
      // Turbo spool capability ramps sharply between 2,800 and 4,100 rpm
      const spoolRaw = Math.max(0, Math.min(1, (clamped - 2700) / 1450));
      const targetSpool = spoolRaw * spoolRaw * (3 - 2 * spoolRaw);
      return { baseNm, fullBoostNm, targetSpool };
    }
  }
  const last = F40_TORQUE_CURVE[F40_TORQUE_CURVE.length - 1];
  return { baseNm: last.baseNm, fullBoostNm: last.fullBoostNm, targetSpool: 0.9 };
}
