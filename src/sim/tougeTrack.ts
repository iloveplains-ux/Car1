import * as THREE from 'three';

export type RoadStyle = 'touge' | 'highway';

export interface TrackSample {
  s: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bankRad: number;
  curvature: number;
  grade: number;
  halfWidth: number;
  roadStyle: RoadStyle;
  highwayFactor: number; // 0 = 2-lane touge, 1 = 4-lane flat highway
}

export interface TrackProjection {
  s: number;
  lateralOffset: number;
  sample: TrackSample;
  onRoad: boolean;
}

export const TOUGE_CONFIG = {
  roadWidth: 7.6,           // Narrow 2-lane mountain touge road width
  highwayRoadWidth: 15.2,   // Wide 4-lane valley highway road width (4 x 3.8m lanes)
  shoulderWidth: 0.85,      // Paved outer margin to steel guardrail
  totalHalfWidth: 4.65,     // Touge half-width: 3.8 + 0.85
  highwayHalfWidth: 8.45,   // 4-lane highway half-width: 7.6 + 0.85
  startS: 252,              // Car spawns 252m along spline so tunnel sits behind it
  tunnelStartS: 10,
  tunnelEndS: 98,
  highwayStartS: 4020,      // Valley floor transition from mountain touge to 4-lane highway
  yForkS: 5920,             // Y-connector split at end of 4-lane highway (right branch climbs!)
  sector1Dist: 4020,        // Sector 1: Downhill Mountain Pine Forest Touge
  sector2Dist: 5920,        // Sector 2: 4-Lane Valley Highway -> Y-Connector
} as const;

interface ControlWaypoint {
  dx: number;      // heading change in degrees over this segment
  len: number;     // segment length in meters
  dy: number;      // elevation delta in meters
  bankDeg: number; // road camber (+ tilts right side up / banks left turns)
}

export interface BrakeMarker {
  s: number;
  side: number;
  distanceM: 100 | 50;
}

/**
 * ~8.1 km non-loop route engineered for ~3 minutes of hard driving with real braking zones:
 * - Approach (0..250m): Mountain stone tunnel & curving ridge entry behind start
 * - Sector 1 (250..4,020m): High-speed ridge straights dropping into sharp technical turns and switchback hairpins
 * - Sector 2 (4,020..5,920m): Decently flat 4-lane valley highway with slight high-speed sweepers
 * - Y-Connector (5,920m): Special highway Y-split — left fork closed, right fork climbs back up
 * - Sector 3 (5,920..8,405m): Second touge climb starting in dense bamboo + birch, pines taking over at summit
 */
const SEGMENTS: ControlWaypoint[] = [
  // Scenic behind-start mountain pass curve & tunnel exit (0..250m)
  { dx: 38, len: 140, dy: 2, bankDeg: -2.0 },
  { dx: 0, len: 110, dy: 0, bankDeg: 0 },

  // Sector 1: Mountain Ridge Launch & Technical Downhill Forest Touge (250..4,020m)
  { dx: 0, len: 380, dy: -2, bankDeg: 0 },         // Launch straight (speeds reach 200+ km/h)
  { dx: -82, len: 185, dy: -8, bankDeg: 5.5 },     // Turn 1: Heavy braking zone into Sharp Left 82°
  { dx: 4, len: 260, dy: -6, bankDeg: 0 },         // Ridge acceleration straight
  { dx: 86, len: 185, dy: -10, bankDeg: -5.5 },    // Turn 2: Heavy braking into Sharp Right 86°
  { dx: -88, len: 190, dy: -12, bankDeg: 6.0 },    // Turn 3: Technical Counter-Left 88° Chicane
  { dx: 4, len: 440, dy: -14, bankDeg: 0 },        // Fast ridge straightaway (speeds reach 215 km/h)
  { dx: 76, len: 190, dy: -12, bankDeg: -5.0 },    // Turn 4: Heavy braking into Ridge Drop Right 76°
  { dx: -8, len: 340, dy: -16, bankDeg: 0 },       // Downhill high-speed chute (speeds reach 205+ km/h)
  { dx: -128, len: 175, dy: -18, bankDeg: 6.5 },   // Hairpin 1: Massive Braking Zone (Left 128°)
  { dx: 8, len: 240, dy: -12, bankDeg: 0 },        // Switchback connecting sprint
  { dx: 124, len: 175, dy: -18, bankDeg: -6.5 },   // Hairpin 2: Heavy Braking Zone (Right 124°)
  { dx: -14, len: 260, dy: -14, bankDeg: 1.5 },    // Downhill forest blast
  { dx: -94, len: 180, dy: -14, bankDeg: 5.5 },    // Hairpin 3: Heavy braking Left Hook 94°
  { dx: 88, len: 195, dy: -10, bankDeg: -5.0 },    // Valley Gorge Right Sweeper
  { dx: 0, len: 375, dy: -5, bankDeg: 0 },         // Fast transition straight into Highway 4-lane

  // Sector 2: Flat 4-Lane Valley Highway with Slight High-Speed Turns (4,020..5,920m)
  { dx: -14, len: 360, dy: -1, bankDeg: 1.0 },
  { dx: 18, len: 440, dy: 0, bankDeg: -1.5 },
  { dx: -16, len: 420, dy: 1, bankDeg: 1.5 },
  { dx: 12, len: 380, dy: 0, bankDeg: -1.0 },
  { dx: 0, len: 300, dy: 0, bankDeg: 0 },          // Straight Y-Connector approach

  // Y-Connector Right Fork & Sector 3: Bamboo/Birch -> Pine Uphill Touge Climb (5,920..8,405m)
  { dx: 26, len: 170, dy: 4, bankDeg: -3.5 },      // Right arm of Y-Connector
  { dx: -54, len: 210, dy: 10, bankDeg: 4.5 },     // Climbing Bamboo Gorge S-Left
  { dx: 68, len: 200, dy: 12, bankDeg: -5.0 },     // Climbing Bamboo Gorge S-Right
  { dx: -106, len: 185, dy: 14, bankDeg: 6.0 },    // Bamboo Hairpin 1: Heavy braking Left 106°
  { dx: 10, len: 250, dy: 12, bankDeg: 0 },        // Uphill boost burst
  { dx: 112, len: 180, dy: 15, bankDeg: -6.0 },    // Bamboo Hairpin 2: Heavy braking Right 112°
  { dx: -74, len: 195, dy: 14, bankDeg: 5.0 },     // Transition into Pines
  { dx: 52, len: 210, dy: 14, bankDeg: -4.0 },
  { dx: -108, len: 185, dy: 16, bankDeg: 6.5 },    // High Pine Hairpin 3: Final Switchback 108°
  { dx: 20, len: 270, dy: 14, bankDeg: 0 },        // Upper ridge blast
  { dx: -24, len: 230, dy: 10, bankDeg: 2.0 },
  { dx: 0, len: 200, dy: 6, bankDeg: 0 },          // Summit Finish Gantry straight
];

export class TougeTrack {
  public readonly totalLength: number;
  public readonly samples: TrackSample[] = [];
  public readonly leftSpurSamples: TrackSample[] = [];
  public readonly stepSize = 2.0; // 2m resolution lookup table
  public readonly centerlinePoints: THREE.Vector3[] = [];
  public readonly turnSigns: { s: number; side: number; direction: 'left' | 'right' }[] = [];
  public readonly brakeMarkers: BrakeMarker[] = [];

  constructor() {
    const controlPts: THREE.Vector3[] = [];
    const controlBanks: number[] = [];

    let x = 0;
    let y = 185; // Start high on mountain ridge (185m), descend to 36m valley, climb back to 177m
    let z = 0;
    let heading = 0; // +Z forward

    controlPts.push(new THREE.Vector3(x, y, z));
    controlBanks.push(0);

    for (const seg of SEGMENTS) {
      const subSteps = Math.max(4, Math.round(seg.len / 40));
      const dHeading = THREE.MathUtils.degToRad(seg.dx) / subSteps;
      const dLen = seg.len / subSteps;
      const dY = seg.dy / subSteps;
      const bankRad = THREE.MathUtils.degToRad(seg.bankDeg);

      for (let i = 0; i < subSteps; i++) {
        heading += dHeading;
        x += Math.sin(heading) * dLen;
        z += Math.cos(heading) * dLen;
        y += dY;
        controlPts.push(new THREE.Vector3(x, y, z));
        controlBanks.push(bankRad);
      }
    }

    const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.45);
    const approxLen = curve.getLength();
    const numSamples = Math.floor(approxLen / this.stepSize);

    const worldUp = new THREE.Vector3(0, 1, 0);
    const prevTangent = new THREE.Vector3();

    for (let i = 0; i <= numSamples; i++) {
      const u = i / numSamples;
      const pos = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();

      const fIdx = u * (controlBanks.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(controlBanks.length - 1, i0 + 1);
      const frac = fIdx - i0;
      const bankRad = THREE.MathUtils.lerp(controlBanks[i0], controlBanks[i1], frac);

      const flatRight = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
      const flatUp = new THREE.Vector3().crossVectors(flatRight, tan).normalize();

      const right = flatRight.clone().applyAxisAngle(tan, bankRad).normalize();
      const up = flatUp.clone().applyAxisAngle(tan, bankRad).normalize();

      let curvature = 0;
      if (i > 0) {
        const angle = prevTangent.angleTo(tan);
        const crossY = prevTangent.x * tan.z - prevTangent.z * tan.x;
        curvature = (crossY >= 0 ? 1 : -1) * (angle / this.stepSize);
      }
      prevTangent.copy(tan);

      const s = i * this.stepSize;

      // Smoothly transition road halfWidth: 2-lane touge (4.65m) <-> 4-lane highway (8.45m)
      const hwEntry = THREE.MathUtils.smoothstep(
        s,
        TOUGE_CONFIG.highwayStartS,
        TOUGE_CONFIG.highwayStartS + 90,
      );
      const hwExit = THREE.MathUtils.smoothstep(
        s,
        TOUGE_CONFIG.yForkS,
        TOUGE_CONFIG.yForkS + 85,
      );
      const highwayFactor = THREE.MathUtils.clamp(hwEntry * (1 - hwExit), 0, 1);
      const halfWidth = THREE.MathUtils.lerp(
        TOUGE_CONFIG.totalHalfWidth,
        TOUGE_CONFIG.highwayHalfWidth,
        highwayFactor,
      );
      const roadStyle: RoadStyle =
        s >= TOUGE_CONFIG.highwayStartS + 40 && s <= TOUGE_CONFIG.yForkS + 20
          ? 'highway'
          : 'touge';

      this.samples.push({
        s,
        position: pos,
        tangent: tan,
        right,
        up,
        bankRad,
        curvature,
        grade: tan.y,
        halfWidth,
        roadStyle,
        highwayFactor,
      });
      this.centerlinePoints.push(pos);
    }

    this.totalLength = (this.samples.length - 1) * this.stepSize;

    // Build Left Spur of the Y-Connector (240m 2-lane closed branch diverging left from highway)
    this.buildLeftYForkSpur();

    // Place 100m / 50m brake marker boards and chevrons before technical corners
    let lastSignS = TOUGE_CONFIG.startS;
    const minSampleIdx = Math.ceil((TOUGE_CONFIG.startS + 30) / this.stepSize);
    for (let i = minSampleIdx; i < this.samples.length - 25; i++) {
      const samp = this.samples[i];
      if (samp.highwayFactor > 0.25) continue;
      if (Math.abs(samp.curvature) > 0.0115 && samp.s - lastSignS > 105) {
        const dir = samp.curvature > 0 ? 'right' : 'left';
        const outsideSide = dir === 'right' ? -1 : 1;

        // 100m and 50m countdown boards preceding the braking point
        this.brakeMarkers.push({
          s: Math.max(TOUGE_CONFIG.startS + 10, samp.s - 95),
          side: outsideSide,
          distanceM: 100,
        });
        this.brakeMarkers.push({
          s: Math.max(TOUGE_CONFIG.startS + 10, samp.s - 48),
          side: outsideSide,
          distanceM: 50,
        });

        // Triple apex chevrons guiding through the corner
        this.turnSigns.push({ s: samp.s - 18, side: outsideSide, direction: dir });
        this.turnSigns.push({ s: samp.s + 8, side: outsideSide, direction: dir });
        this.turnSigns.push({ s: samp.s + 34, side: outsideSide, direction: dir });
        lastSignS = samp.s + 90;
      }
    }
  }

  private buildLeftYForkSpur() {
    const forkBase = this.sampleAt(TOUGE_CONFIG.yForkS);
    const spurLen = 240;
    const spurSteps = Math.floor(spurLen / this.stepSize);
    const worldUp = new THREE.Vector3(0, 1, 0);

    // Center of left 2 highway lanes (-3.8m offset aligns outer left edge flush at -8.45m)
    const cx0 = forkBase.position.x - forkBase.right.x * 3.8;
    const cy0 = forkBase.position.y;
    const cz0 = forkBase.position.z - forkBase.right.z * 3.8;
    let heading = Math.atan2(forkBase.tangent.x, forkBase.tangent.z);

    let px = cx0;
    let py = cy0;
    let pz = cz0;

    for (let i = 0; i <= spurSteps; i++) {
      const dist = i * this.stepSize;
      // Smoothly ramp left turn rate (-24 degrees total over 240m)
      const turnEase = THREE.MathUtils.smoothstep(dist, 0, 55);
      if (i > 0) {
        heading -= THREE.MathUtils.degToRad(0.22) * turnEase;
        px += Math.sin(heading) * this.stepSize;
        pz += Math.cos(heading) * this.stepSize;
      }

      // Drop Y by 2.5cm inside the 0..40m overlap apron so asphalt triangles never Z-fight
      const overlapDrop = -0.025 * (1 - THREE.MathUtils.smoothstep(dist, 4, 42));

      const tan = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).normalize();
      const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();

      this.leftSpurSamples.push({
        s: dist,
        position: new THREE.Vector3(px, py + overlapDrop, pz),
        tangent: tan,
        right,
        up,
        bankRad: 0,
        curvature: -0.002 * turnEase,
        grade: 0,
        halfWidth: TOUGE_CONFIG.totalHalfWidth,
        roadStyle: 'touge',
        highwayFactor: 0,
      });
    }
  }

  public get runLength(): number {
    return Math.max(100, this.totalLength - TOUGE_CONFIG.startS - 14);
  }

  public sampleAt(s: number): TrackSample {
    const clampedS = Math.max(0, Math.min(this.totalLength, s));
    const idxFloat = clampedS / this.stepSize;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(this.samples.length - 1, i0 + 1);
    const t = idxFloat - i0;

    if (i0 === i1 || t <= 0.0001) return this.samples[i0];

    const a = this.samples[i0];
    const b = this.samples[i1];
    return {
      s: clampedS,
      position: new THREE.Vector3().lerpVectors(a.position, b.position, t),
      tangent: new THREE.Vector3().lerpVectors(a.tangent, b.tangent, t).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, t).normalize(),
      up: new THREE.Vector3().lerpVectors(a.up, b.up, t).normalize(),
      bankRad: THREE.MathUtils.lerp(a.bankRad, b.bankRad, t),
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, t),
      grade: THREE.MathUtils.lerp(a.grade, b.grade, t),
      halfWidth: THREE.MathUtils.lerp(a.halfWidth, b.halfWidth, t),
      roadStyle: t < 0.5 ? a.roadStyle : b.roadStyle,
      highwayFactor: THREE.MathUtils.lerp(a.highwayFactor, b.highwayFactor, t),
    };
  }

  /**
   * Fast local window projection onto track spline using hintS.
   * Falls back to coarse full scan if car jumped far.
   */
  public project(x: number, z: number, hintS: number): TrackProjection {
    const centerIdx = Math.max(0, Math.min(this.samples.length - 1, Math.round(hintS / this.stepSize)));
    const searchRadius = 60; // +/- 120m window
    const startIdx = Math.max(0, centerIdx - searchRadius);
    const endIdx = Math.min(this.samples.length - 1, centerIdx + searchRadius);

    let bestIdx = centerIdx;
    let bestDistSq = Infinity;

    for (let i = startIdx; i <= endIdx; i++) {
      const p = this.samples[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    if (bestDistSq > 1600) {
      for (let i = 0; i < this.samples.length; i += 4) {
        const p = this.samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const sCenter = this.samples[bestIdx];
    const relX = x - sCenter.position.x;
    const relZ = z - sCenter.position.z;
    const along = relX * sCenter.tangent.x + relZ * sCenter.tangent.z;
    const refinedS = Math.max(0, Math.min(this.totalLength, sCenter.s + along));
    const refined = this.sampleAt(refinedS);

    const dx = x - refined.position.x;
    const dz = z - refined.position.z;
    const flatRightX = refined.right.x;
    const flatRightZ = refined.right.z;
    const flatLen = Math.hypot(flatRightX, flatRightZ) || 1;
    const lateralOffset = (dx * flatRightX + dz * flatRightZ) / flatLen;

    return {
      s: refinedS,
      lateralOffset,
      sample: refined,
      onRoad: Math.abs(lateralOffset) <= refined.halfWidth,
    };
  }

  public getUpcomingCallout(s: number): {
    label: string;
    detail: string;
    severity: 'info' | 'caution' | 'brake';
    distanceM: number;
  } | null {
    // Check special highway / Y-fork / finish landmarks first
    const distToHighway = TOUGE_CONFIG.highwayStartS - s;
    if (distToHighway > 15 && distToHighway <= 180) {
      return {
        label: '4-Lane Valley Highway',
        detail: `${Math.round(distToHighway)} m`,
        severity: 'info',
        distanceM: distToHighway,
      };
    }

    const distToYFork = TOUGE_CONFIG.yForkS - s;
    if (distToYFork > -15 && distToYFork <= 240) {
      return {
        label: 'Y-Junction · Keep Right',
        detail: distToYFork > 0 ? `${Math.round(distToYFork)} m` : 'Bamboo Climb',
        severity: 'caution',
        distanceM: Math.max(0, distToYFork),
      };
    }

    const distToFinish = this.totalLength - 14 - s;
    if (distToFinish > 0 && distToFinish <= 220) {
      return {
        label: 'Summit Finish Gantry',
        detail: `${Math.round(distToFinish)} m`,
        severity: 'info',
        distanceM: distToFinish,
      };
    }

    // Scan 22m..175m ahead for sharpest upcoming corner curvature
    const startIdx = Math.min(this.samples.length - 1, Math.max(0, Math.floor((s + 22) / this.stepSize)));
    const endIdx = Math.min(this.samples.length - 1, Math.floor((s + 175) / this.stepSize));
    let peakAbsCurv = 0;
    let peakCurv = 0;
    let peakS = s;

    for (let i = startIdx; i <= endIdx; i++) {
      const samp = this.samples[i];
      const ac = Math.abs(samp.curvature);
      if (ac > peakAbsCurv) {
        peakAbsCurv = ac;
        peakCurv = samp.curvature;
        peakS = samp.s;
      }
    }

    if (peakAbsCurv < 0.0085) return null;

    const dir = peakCurv > 0 ? 'Right' : 'Left';
    const distM = Math.max(10, Math.round((peakS - s) / 5) * 5);

    if (peakAbsCurv >= 0.0155) {
      return {
        label: `Hairpin ${dir} · Brake`,
        detail: `${distM} m`,
        severity: 'brake',
        distanceM: distM,
      };
    }
    if (peakAbsCurv >= 0.0115) {
      return {
        label: `Sharp ${dir} · Brake`,
        detail: `${distM} m`,
        severity: 'caution',
        distanceM: distM,
      };
    }
    return {
      label: `Fast ${dir} Sweeper`,
      detail: `${distM} m`,
      severity: 'info',
      distanceM: distM,
    };
  }
}

