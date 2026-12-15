import * as THREE from 'three';
import { F40_SPECS, sampleTorqueCurve } from './f40Specs';
import { TOUGE_CONFIG, TougeTrack, TrackProjection } from './tougeTrack';

export interface DriverInput {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1 (left) .. +1 (right)
  handbrake: boolean;
  isGamepad?: boolean;
}

export interface F40Telemetry {
  speedMs: number;
  speedKmh: number;
  speedMph: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..5
  boostBar: number; // -0.55 vacuum .. +1.10 bar
  throttle: number;
  brake: number;
  steerAngleRad: number;
  wheelSpinRad: number;
  longitudinalG: number;
  lateralG: number;
  slipRatio: number;
  brakeTemp: number; // 0..1 for rotor glow
  shiftKickPulse: number; // 0..1 decays after gear shift
  backfirePulse: number; // 0..1 exhaust flame/flash pulse
  guardrailImpactPulse: number; // 0..1 scrape/hit feedback
  pitchRad: number; // suspension dive / squat
  rollRad: number;  // suspension body roll
  trackS: number;
  trackProgress: number; // 0..1
  lateralOffset: number;
  headingRad: number;
  position: THREE.Vector3;
  roadUp: THREE.Vector3;
  roadTangent: THREE.Vector3;
  finished: boolean;
  elapsedSec: number;
  sector1Sec: number | null;
  sector2Sec: number | null;
  topSpeedKmh: number;
  peakLateralG: number;
  revLimiterActive: boolean;
  onKerb: boolean;
  oilPressureBar: number; // 0..10 bar
  waterTempC: number;     // 60..120 °C
  oilTempC: number;       // 60..140 °C
  fuelRatio: number;      // 0..1 (Empty to Full)
  tripKm: number;
}

const GRAVITY = 9.81;

export class F40Physics {
  public readonly track: TougeTrack;

  // World-space vehicle kinematics
  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3(); // world XZ velocity
  public headingRad = 0; // 0 = +Z, + = turning right (-X/+Z? Let's define forward = (sin(h), 0, cos(h)))
  public yawRate = 0;

  // Powertrain & manual transaxle state
  public gear = 1; // Starts in 1st gear ready to launch
  public rpm: number = F40_SPECS.idleRpm;
  public boostBar = -0.45;
  public turboSpool = 0; // 0..1
  public shiftCutTimer = 0;
  public shiftKickPulse = 0;
  public backfirePulse = 0;
  public guardrailImpactPulse = 0;
  public revLimiterActive = false;
  public onKerb = false;

  // Collision & internal simulation timers
  private simClockSec = 0;
  private barrierHitCooldown = 0;

  // Smooth input state
  private steerFiltered = 0;
  private throttleFiltered = 0;
  private brakeFiltered = 0;

  // Suspension & wheel visual states
  public pitchRad = 0;
  public rollRad = 0;
  public steerAngleRad = 0;
  public wheelSpinRad = 0;
  public brakeTemp = 0;
  public longitudinalG = 0;
  public lateralG = 0;
  public slipRatio = 0;

  // Run timing & sectors
  public runStarted = false;
  public finished = false;
  public elapsedSec = 0;
  public sector1Sec: number | null = null;
  public sector2Sec: number | null = null;
  public topSpeedKmh = 0;
  public peakLateralG = 0;
  public trackS = 0;
  public currentProjection: TrackProjection;

  // Auxiliary working gauges (thermodynamics & fuel)
  public waterTempC = 82;
  public oilTempC = 88;
  public fuelRatio = 0.88;
  public drivenDistanceM = 0;

  constructor(track: TougeTrack) {
    this.track = track;
    this.currentProjection = this.track.project(0, 0, TOUGE_CONFIG.startS);
    this.resetToStart();
  }

  public resetToStart() {
    const start = this.track.sampleAt(TOUGE_CONFIG.startS);
    this.position.copy(start.position);
    this.velocity.set(0, 0, 0);
    this.headingRad = Math.atan2(start.tangent.x, start.tangent.z);
    this.yawRate = 0;
    this.gear = 1;
    this.rpm = F40_SPECS.idleRpm;
    this.boostBar = -0.45;
    this.turboSpool = 0;
    this.shiftCutTimer = 0;
    this.shiftKickPulse = 0;
    this.backfirePulse = 0;
    this.guardrailImpactPulse = 0;
    this.revLimiterActive = false;
    this.onKerb = false;
    this.simClockSec = 0;
    this.barrierHitCooldown = 0;
    this.steerFiltered = 0;
    this.throttleFiltered = 0;
    this.brakeFiltered = 0;
    this.pitchRad = 0;
    this.rollRad = 0;
    this.steerAngleRad = 0;
    this.wheelSpinRad = 0;
    this.brakeTemp = 0;
    this.longitudinalG = 0;
    this.lateralG = 0;
    this.slipRatio = 0;
    this.runStarted = false;
    this.finished = false;
    this.elapsedSec = 0;
    this.sector1Sec = null;
    this.sector2Sec = null;
    this.topSpeedKmh = 0;
    this.peakLateralG = 0;
    this.waterTempC = 82;
    this.oilTempC = 88;
    this.fuelRatio = 0.88;
    this.drivenDistanceM = 0;
    this.trackS = start.s;
    this.currentProjection = this.track.project(this.position.x, this.position.z, start.s);
  }

  public upshift(): boolean {
    if (this.gear >= 5) return false;
    const prevBoost = this.boostBar;
    this.gear = this.gear === -1 ? 0 : this.gear + 1;
    this.shiftCutTimer = 0.13; // Brief manual clutch/ignition cut
    this.shiftKickPulse = 1.0;
    // Retain partial twin-turbo shaft inertia across quick manual upshifts
    this.turboSpool *= 0.68;
    if (prevBoost > 0.35 || this.rpm > 5200) {
      this.backfirePulse = 1.0;
    }
    return true;
  }

  public downshift(): boolean {
    if (this.gear <= -1) return false;
    const prevGear = this.gear;
    this.gear = this.gear === 0 ? -1 : this.gear - 1;
    this.shiftCutTimer = 0.11;
    this.shiftKickPulse = 0.85;
    // Authentic mechanical heel-toe rev-match blip when dropping into a forward gear
    if (prevGear > 1 && this.gear >= 1) {
      const nextRatio = this.getGearRatio(this.gear) * F40_SPECS.finalDrive;
      const speedFwd = Math.hypot(this.velocity.x, this.velocity.z);
      const coupledNextRpm = ((speedFwd / F40_SPECS.wheelRadiusM) * nextRatio) * (60 / (2 * Math.PI));
      const targetBlip = Math.min(F40_SPECS.redlineRpm - 150, Math.max(this.rpm + 950, coupledNextRpm * 0.94));
      this.rpm = Math.max(this.rpm, targetBlip);
    }
    if (this.rpm > 4500) {
      this.backfirePulse = 0.85;
    }
    return true;
  }

  public setDirectGear(nextGear: number): boolean {
    if (nextGear < -1 || nextGear > 5 || nextGear === this.gear) return false;
    this.gear = nextGear;
    this.shiftCutTimer = 0.13;
    this.shiftKickPulse = 0.9;
    return true;
  }

  private getGearRatio(gear: number): number {
    if (gear === -1) return F40_SPECS.reverseRatio;
    if (gear === 0) return 0;
    return F40_SPECS.gearRatios[gear - 1] ?? 0;
  }

  public step(dt: number, input: DriverInput) {
    this.simClockSec += dt;
    if (this.barrierHitCooldown > 0) {
      this.barrierHitCooldown = Math.max(0, this.barrierHitCooldown - dt);
    }

    // Decay visual pulses
    this.shiftKickPulse = Math.max(0, this.shiftKickPulse - dt * 3.6);
    this.backfirePulse = Math.max(0, this.backfirePulse - dt * 5.2);
    this.guardrailImpactPulse = Math.max(0, this.guardrailImpactPulse - dt * 4.5);

    if (this.shiftCutTimer > 0) {
      this.shiftCutTimer = Math.max(0, this.shiftCutTimer - dt);
    }

    // Crisp analog pedal response for R2/L2 triggers and clean keyboard feathering
    const pedalRate = input.isGamepad ? 28 : 19;
    this.throttleFiltered += (input.throttle - this.throttleFiltered) * (1 - Math.exp(-pedalRate * dt));
    this.brakeFiltered += (input.brake - this.brakeFiltered) * (1 - Math.exp(-(pedalRate + 2) * dt));

    const forwardX = Math.sin(this.headingRad);
    const forwardZ = Math.cos(this.headingRad);
    // In Three.js (+X left, +Y up, +Z forward), driverRight = forward x up = (-cos(h), 0, sin(h))
    const rightX = -Math.cos(this.headingRad);
    const rightZ = Math.sin(this.headingRad);

    const vForward = this.velocity.x * forwardX + this.velocity.z * forwardZ;
    const vLateral = this.velocity.x * rightX + this.velocity.z * rightZ;
    const speedMs = Math.hypot(vForward, vLateral);

    // Smooth progressive analog steering vs keyboard assist
    const steerFilterRate = input.isGamepad
      ? THREE.MathUtils.lerp(14.5, 8.5, Math.min(1, speedMs / 78))
      : THREE.MathUtils.lerp(11.5, 6.2, Math.min(1, speedMs / 75));
    this.steerFiltered += (input.steer - this.steerFiltered) * (1 - Math.exp(-steerFilterRate * dt));

    // Speed-sensitive steering rack (31.5 deg tight hairpins -> 6.5 deg micro-precision at 270+ km/h)
    const maxSteerDeg = THREE.MathUtils.lerp(31.5, 6.5, Math.pow(Math.min(1, speedMs / 75), 0.74));
    const steerAngle = THREE.MathUtils.degToRad(maxSteerDeg) * this.steerFiltered;
    this.steerAngleRad = steerAngle;

    // Start run timer on first throttle/movement
    if (!this.runStarted && !this.finished && (input.throttle > 0.1 || speedMs > 1.5)) {
      this.runStarted = true;
    }
    if (this.runStarted && !this.finished) {
      this.elapsedSec += dt;
    }

    // Powertrain & Twin-IHI Turbo Boost Simulation
    const effectiveThrottle = this.shiftCutTimer > 0 ? 0 : this.throttleFiltered;
    const ratio = this.getGearRatio(this.gear);
    const totalRatio = ratio * F40_SPECS.finalDrive;

    const wheelAngularVel = vForward / F40_SPECS.wheelRadiusM;
    const coupledRpm = Math.abs(wheelAngularVel * totalRatio) * (60 / (2 * Math.PI));

    // Clutch slip blend below ~18 km/h + gentle anti-stall slip if lugging below 2,000 RPM on throttle
    let clutchBlend =
      this.gear === 0 || this.shiftCutTimer > 0
        ? 0
        : THREE.MathUtils.smoothstep(Math.abs(vForward), 1.5, 9.5);
    if (clutchBlend > 0.3 && coupledRpm < F40_SPECS.idleRpm + 950 && effectiveThrottle > 0.35) {
      const antiStall = THREE.MathUtils.clamp((coupledRpm - F40_SPECS.idleRpm) / 950, 0.18, 1);
      clutchBlend *= antiStall;
    }

    const freeRevTarget =
      F40_SPECS.idleRpm + effectiveThrottle * (F40_SPECS.redlineRpm - F40_SPECS.idleRpm);
    const targetRpm = THREE.MathUtils.lerp(
      freeRevTarget,
      Math.max(F40_SPECS.idleRpm, coupledRpm),
      clutchBlend,
    );

    const rpmRate = this.gear === 0 || clutchBlend < 0.4 ? 14.0 : 28.0;
    this.rpm += (targetRpm - this.rpm) * (1 - Math.exp(-rpmRate * dt));
    this.rpm = THREE.MathUtils.clamp(this.rpm, F40_SPECS.idleRpm - 120, F40_SPECS.revLimiterCutRpm + 80);

    // Fuel-cut rev limiter at 7,750 - 7,850 rpm (manual-only: never auto-upshifts!)
    this.revLimiterActive = this.rpm >= F40_SPECS.redlineRpm;
    const limiterMultiplier = this.revLimiterActive
      ? (Math.sin(this.simClockSec * 90) > 0 ? 0.08 : 0.45)
      : 1.0;

    const { baseNm, fullBoostNm, targetSpool } = sampleTorqueCurve(this.rpm);

    // Twin-turbo spool builds rapidly when throttle is open above 2,900 rpm and bleeds naturally on lift
    const desiredSpool = effectiveThrottle > 0.15 ? targetSpool * Math.pow(effectiveThrottle, 0.7) : 0;
    const spoolRate = desiredSpool > this.turboSpool ? 2.8 + (this.rpm / 7000) * 2.5 : (this.shiftCutTimer > 0 ? 1.8 : 4.5);
    this.turboSpool += (desiredSpool - this.turboSpool) * (1 - Math.exp(-spoolRate * dt));

    const targetBoostBar =
      effectiveThrottle < 0.1
        ? -0.55 + (this.rpm / F40_SPECS.redlineRpm) * 0.15
        : THREE.MathUtils.lerp(-0.1, F40_SPECS.maxBoostBar, this.turboSpool);
    this.boostBar += (targetBoostBar - this.boostBar) * (1 - Math.exp(-10 * dt));

    // Engine torque output (Nm)
    const engineTorqueNm =
      this.gear === 0
        ? 0
        : THREE.MathUtils.lerp(baseNm, fullBoostNm, this.turboSpool) *
          effectiveThrottle *
          limiterMultiplier;

    // Engine braking on closed throttle
    const engineBrakeNm =
      this.gear !== 0 && effectiveThrottle < 0.08 && Math.abs(vForward) > 2
        ? -Math.sign(ratio) * (24 + (this.rpm / F40_SPECS.redlineRpm) * 65)
        : 0;

    const driveTorqueAtWheel =
      (engineTorqueNm + engineBrakeNm) * totalRatio * F40_SPECS.drivetrainEfficiency;

    // Aerodynamic drag & downforce
    const aeroDrag =
      0.5 *
      F40_SPECS.airDensity *
      F40_SPECS.dragCoeff *
      F40_SPECS.frontalAreaM2 *
      speedMs *
      Math.abs(vForward);

    const aeroDownforceN =
      0.5 *
      F40_SPECS.airDensity *
      F40_SPECS.downforceCoeff *
      F40_SPECS.frontalAreaM2 *
      vForward *
      vForward;

    // Road slope & camber gravity forces from track spline
    const proj = this.currentProjection;
    const sample = proj.sample;
    const roadGradeAlongCar = sample.tangent.y * (forwardX * sample.tangent.x + forwardZ * sample.tangent.z);
    const slopeForceN = -F40_SPECS.massKg * GRAVITY * roadGradeAlongCar;
    const bankForceLatN = F40_SPECS.massKg * GRAVITY * Math.sin(sample.bankRad) * (forwardX * sample.tangent.x + forwardZ * sample.tangent.z);

    // Normal loads on front/rear axles with dynamic longitudinal weight transfer
    const totalNormalN = F40_SPECS.massKg * GRAVITY + aeroDownforceN;
    const weightTransferN =
      (F40_SPECS.massKg * (this.longitudinalG * GRAVITY) * F40_SPECS.cgHeightM) /
      F40_SPECS.wheelbaseM;

    const frontNormalN = Math.max(
      1800,
      totalNormalN * F40_SPECS.frontWeightBias - weightTransferN,
    );
    const rearNormalN = Math.max(
      2000,
      totalNormalN * F40_SPECS.rearWeightBias + weightTransferN,
    );

    // Longitudinal forces: drive vs braking vs drag/rolling resistance
    const rawDriveForceN =
      this.gear === 0 ? 0 : driveTorqueAtWheel / F40_SPECS.wheelRadiusM;

    // Rear tire traction cap (realistic Pirelli P Zero 335/35 ZR17 grip ~1.06g peak longitudinal)
    const maxRearTractionN = rearNormalN * 1.12;
    const clampedDriveForceN = THREE.MathUtils.clamp(
      rawDriveForceN,
      -maxRearTractionN,
      maxRearTractionN,
    );

    const brakeDecelForce =
      this.brakeFiltered * F40_SPECS.massKg * GRAVITY * F40_SPECS.maxBrakeG +
      (input.handbrake ? F40_SPECS.massKg * GRAVITY * 0.65 : 0);

    const brakeSign = Math.abs(vForward) > 0.25 ? -Math.sign(vForward) : 0;
    const rollingDragN =
      Math.abs(vForward) > 0.1
        ? -Math.sign(vForward) * F40_SPECS.rollingResistanceCoeff * totalNormalN
        : 0;

    const netLongForceN =
      clampedDriveForceN +
      brakeSign * brakeDecelForce -
      aeroDrag +
      rollingDragN +
      slopeForceN;

    // Stop cleanly when stationary and braking with no throttle
    let longAccel = netLongForceN / F40_SPECS.massKg;
    if (Math.abs(vForward) < 0.4 && this.brakeFiltered > 0.2 && effectiveThrottle < 0.1) {
      longAccel = 0;
      this.velocity.multiplyScalar(0.8);
    }

    // Lateral Tire Physics (Pacejka-inspired bicycle + load transfer calibrated to 1.01g skidpad)
    const halfWheelbaseFront = F40_SPECS.wheelbaseM * F40_SPECS.rearWeightBias;
    const halfWheelbaseRear = F40_SPECS.wheelbaseM * F40_SPECS.frontWeightBias;

    let latForceFrontN = 0;
    let latForceRearN = 0;
    let yawTorqueNm = 0;

    if (speedMs > 0.8) {
      const safeVx = Math.max(2.2, Math.abs(vForward));
      // With +yawRate turning LEFT (+X) and +steerAngle turning RIGHT (+driverRight):
      const slipFront =
        Math.atan2(vLateral - this.yawRate * halfWheelbaseFront, safeVx) -
        steerAngle * Math.sign(vForward || 1);
      const slipRear = Math.atan2(vLateral + this.yawRate * halfWheelbaseRear, safeVx);

      // Peak lateral friction calibrated to 1.01g on F40 P Zeros (+ slight aero gain)
      const muPeak = F40_SPECS.skidpadMaxG;
      const rearGripFactor = input.handbrake ? 0.52 : 1.0;

      // Smooth saturation curve (Pacejka magic formula approximation)
      const pacejka = (alpha: number, peakMu: number, stiffness: number) => {
        const s = Math.sin(1.45 * Math.atan(stiffness * alpha));
        return -peakMu * s;
      };

      // Longitudinal-lateral friction circle coupling on rear tires under heavy boost
      const rearLongUsage = Math.min(0.85, Math.abs(clampedDriveForceN) / maxRearTractionN);
      const rearLatMu = muPeak * rearGripFactor * Math.sqrt(Math.max(0.25, 1 - rearLongUsage * rearLongUsage * 0.55));

      latForceFrontN = pacejka(slipFront, muPeak * 1.02, 10.4) * frontNormalN;
      latForceRearN = pacejka(slipRear, rearLatMu, 11.2) * rearNormalN;

      // Positive front lateral force pushes nose RIGHT (decreasing headingRad)
      yawTorqueNm = -(latForceFrontN * halfWheelbaseFront - latForceRearN * halfWheelbaseRear);

      // Continuous speed-scaled pneumatic-trail yaw damping for smooth, predictable micro-steering
      yawTorqueNm -= this.yawRate * (1950 + speedMs * 22);

      this.slipRatio = Math.min(1, (Math.abs(slipFront) + Math.abs(slipRear)) * 2.2);
    } else {
      this.slipRatio = 0;
      this.yawRate *= 0.85;
    }

    const netLatForceN = latForceFrontN + latForceRearN + bankForceLatN;
    const latAccel = netLatForceN / F40_SPECS.massKg;

    // Ferrari F40 yaw moment of inertia (~2,150 kg*m^2)
    const yawInertia = 2150;
    this.yawRate += (yawTorqueNm / yawInertia) * dt;
    this.headingRad += this.yawRate * dt;

    // Integrate local accelerations back into world XZ velocity
    const newForwardX = Math.sin(this.headingRad);
    const newForwardZ = Math.cos(this.headingRad);
    const newRightX = -Math.cos(this.headingRad);
    const newRightZ = Math.sin(this.headingRad);

    const nextVForward = vForward + longAccel * dt;
    const nextVLat = vLateral + latAccel * dt;

    this.velocity.set(
      newForwardX * nextVForward + newRightX * nextVLat,
      0,
      newForwardZ * nextVForward + newRightZ * nextVLat,
    );

    // Advance world position
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Project onto touge track spline & enforce guardrail containment
    const nextProj = this.track.project(this.position.x, this.position.z, this.trackS);
    this.currentProjection = nextProj;
    this.trackS = nextProj.s;

    const guardrailLimit = nextProj.sample.halfWidth - 0.98;
    if (Math.abs(nextProj.lateralOffset) > guardrailLimit) {
      const sign = Math.sign(nextProj.lateralOffset);
      const excess = Math.abs(nextProj.lateralOffset) - guardrailLimit;

      // Horizontal barrier normal (+right is toward right guardrail; sign * nRight points into wall)
      const flatRightX = nextProj.sample.right.x;
      const flatRightZ = nextProj.sample.right.z;
      const flatLen = Math.hypot(flatRightX, flatRightZ) || 1;
      const nRightX = flatRightX / flatLen;
      const nRightZ = flatRightZ / flatLen;

      // Horizontal road tangent orthogonal to nRight in XZ
      const trackTangent = nextProj.sample.tangent;
      const rawTanX = trackTangent.x - (trackTangent.x * nRightX + trackTangent.z * nRightZ) * nRightX;
      const rawTanZ = trackTangent.z - (trackTangent.x * nRightX + trackTangent.z * nRightZ) * nRightZ;
      const tanLen = Math.hypot(rawTanX, rawTanZ) || 1;
      const nTanX = rawTanX / tanLen;
      const nTanZ = rawTanZ / tanLen;

      // Solid wall position clamping: keep car strictly inside the barrier
      this.position.x -= sign * nRightX * excess;
      this.position.z -= sign * nRightZ * excess;

      // Decompose world velocity into barrier-normal and road-tangential components
      const vIntoWall = (this.velocity.x * nRightX + this.velocity.z * nRightZ) * sign;
      const vTan = this.velocity.x * nTanX + this.velocity.z * nTanZ;

      if (vIntoWall >= 0) {
        // Solid Armco contact: zero out inward velocity component, allow smooth sliding along rail with minimal speed bleed
        const vSlide = vTan * Math.exp(-0.02 * dt);
        this.velocity.set(nTanX * vSlide, 0, nTanZ * vSlide);
        this.guardrailImpactPulse = Math.max(this.guardrailImpactPulse, Math.min(1, Math.abs(vIntoWall) * 0.08));

        // When pressed against the rail, rotate car heading parallel to the rail so the whole side presses flush
        const trackHeading = Math.atan2(nTanX, nTanZ);
        let diff = trackHeading - this.headingRad;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.headingRad += diff * Math.min(1, dt * 12.0);
      }
    }

    // Snap vertical position smoothly and exactly to cambered road surface
    const clampedLat = THREE.MathUtils.clamp(
      nextProj.lateralOffset,
      -guardrailLimit,
      guardrailLimit,
    );
    this.position.y =
      nextProj.sample.position.y + clampedLat * nextProj.sample.right.y;

    // Detect inside apex rumble kerbs on sharp corners for tactile haptic + audio feedback
    const sCurv = nextProj.sample.curvature;
    const insideSign = sCurv > 0 ? 1 : -1;
    const insideEdgeDist = nextProj.sample.halfWidth - TOUGE_CONFIG.shoulderWidth;
    this.onKerb =
      nextProj.sample.highwayFactor < 0.25 &&
      Math.abs(sCurv) > 0.011 &&
      speedMs > 6 &&
      nextProj.lateralOffset * insideSign > insideEdgeDist - 0.55;

    // G-forces & suspension dive/squat/roll kinematics
    const rawLongG = THREE.MathUtils.clamp(longAccel / GRAVITY, -1.5, 1.5);
    const rawLatG = THREE.MathUtils.clamp(latAccel / GRAVITY, -1.6, 1.6);
    this.longitudinalG += (rawLongG - this.longitudinalG) * (1 - Math.exp(-14 * dt));
    this.lateralG += (rawLatG - this.lateralG) * (1 - Math.exp(-14 * dt));

    const kerbBuzz = this.onKerb ? Math.sin(this.simClockSec * 95) * 0.0045 : 0;
    const targetPitch = -this.longitudinalG * 0.032 + kerbBuzz; // +pitch = nose dives under braking
    const targetRoll = this.lateralG * 0.048 + kerbBuzz * 0.7; // chassis leans outward in turns
    this.pitchRad += (targetPitch - this.pitchRad) * (1 - Math.exp(-12 * dt));
    this.rollRad += (targetRoll - this.rollRad) * (1 - Math.exp(-12 * dt));

    // Wheel spin & iron brake rotor heat glow
    this.wheelSpinRad = (this.wheelSpinRad + (vForward / F40_SPECS.wheelRadiusM) * dt) % (Math.PI * 200);
    const heatGain = this.brakeFiltered * (speedMs / 65) * dt * 1.4;
    const heatCool = (0.18 + (speedMs / 90) * 0.35) * dt;
    this.brakeTemp = THREE.MathUtils.clamp(this.brakeTemp + heatGain - heatCool, 0, 1);

    // Prevent reversing past the dark cap inside the behind-start tunnel
    if (this.trackS < TOUGE_CONFIG.tunnelStartS + 18) {
      const stop = this.track.sampleAt(TOUGE_CONFIG.tunnelStartS + 18);
      this.trackS = stop.s;
      this.position.x = stop.position.x + stop.right.x * clampedLat;
      this.position.z = stop.position.z + stop.right.z * clampedLat;
      this.velocity.multiplyScalar(0.2);
    }

    // Records, Distance & Sector Splits
    const speedKmh = speedMs * 3.6;
    this.drivenDistanceM += speedMs * dt;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;
    if (Math.abs(this.lateralG) > this.peakLateralG) {
      this.peakLateralG = Math.abs(this.lateralG);
    }

    // Working engine auxiliary gauge thermodynamics
    const targetWater = 82 + (this.rpm / 7800) * 12 + Math.max(0, this.boostBar) * 4.2 - Math.min(6.5, speedKmh * 0.024);
    this.waterTempC += (targetWater - this.waterTempC) * (1 - Math.exp(-0.06 * dt));
    const targetOil = 86 + (this.rpm / 7800) * 18 + Math.max(0, this.boostBar) * 7.5 - Math.min(5, speedKmh * 0.015);
    this.oilTempC += (targetOil - this.oilTempC) * (1 - Math.exp(-0.04 * dt));

    const runTrackS = Math.max(0, this.trackS - TOUGE_CONFIG.startS);
    this.fuelRatio = Math.max(0.06, 0.88 - runTrackS / 72000 - this.drivenDistanceM / 95000);

    if (this.runStarted && !this.finished) {
      if (this.sector1Sec === null && this.trackS >= TOUGE_CONFIG.sector1Dist) {
        this.sector1Sec = this.elapsedSec;
      }
      if (this.sector2Sec === null && this.trackS >= TOUGE_CONFIG.sector2Dist) {
        this.sector2Sec = this.elapsedSec;
      }
      if (this.trackS >= this.track.totalLength - 14) {
        this.finished = true;
      }
    }
  }

  public getTelemetry(): F40Telemetry {
    const speedMs = Math.hypot(this.velocity.x, this.velocity.z);
    const speedKmh = speedMs * 3.6;
    const runTrackS = Math.max(0, this.trackS - TOUGE_CONFIG.startS);
    const oilPressureBar = THREE.MathUtils.clamp(
      2.1 + (this.rpm / 7800) * 4.6 + this.throttleFiltered * 0.45,
      1.8,
      7.6,
    );
    return {
      speedMs,
      speedKmh,
      speedMph: speedKmh * 0.621371,
      rpm: this.rpm,
      gear: this.gear,
      boostBar: this.boostBar,
      throttle: this.throttleFiltered,
      brake: this.brakeFiltered,
      steerAngleRad: this.steerAngleRad,
      wheelSpinRad: this.wheelSpinRad,
      longitudinalG: this.longitudinalG,
      lateralG: this.lateralG,
      slipRatio: this.slipRatio,
      brakeTemp: this.brakeTemp,
      shiftKickPulse: this.shiftKickPulse,
      backfirePulse: this.backfirePulse,
      guardrailImpactPulse: this.guardrailImpactPulse,
      pitchRad: this.pitchRad,
      rollRad: this.rollRad,
      trackS: runTrackS,
      trackProgress: Math.min(1, runTrackS / this.track.runLength),
      lateralOffset: this.currentProjection.lateralOffset,
      headingRad: this.headingRad,
      position: this.position.clone(),
      roadUp: this.currentProjection.sample.up.clone(),
      roadTangent: this.currentProjection.sample.tangent.clone(),
      finished: this.finished,
      elapsedSec: this.elapsedSec,
      sector1Sec: this.sector1Sec,
      sector2Sec: this.sector2Sec,
      topSpeedKmh: this.topSpeedKmh,
      peakLateralG: this.peakLateralG,
      revLimiterActive: this.revLimiterActive,
      onKerb: this.onKerb,
      oilPressureBar,
      waterTempC: this.waterTempC,
      oilTempC: this.oilTempC,
      fuelRatio: this.fuelRatio,
      tripKm: this.drivenDistanceM / 1000,
    };
  }
}
