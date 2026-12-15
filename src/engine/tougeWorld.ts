import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { TOUGE_CONFIG, TougeTrack, TrackSample } from '../sim/tougeTrack';
import type { F40Telemetry } from '../sim/f40Physics';

export interface TreeAssetSpec {
  id: 'pine_tree' | 'spruce' | 'bamboo_bush' | 'birch_tree';
  targetHeightM: number;
}

export interface ForestChunk {
  minS: number;
  maxS: number;
  centerS: number;
  group: THREE.Group;
}

const TREE_SPECS: TreeAssetSpec[] = [
  { id: 'pine_tree', targetHeightM: 12.5 },
  { id: 'spruce', targetHeightM: 14.8 },
  { id: 'bamboo_bush', targetHeightM: 8.4 },
  { id: 'birch_tree', targetHeightM: 11.5 },
];

function createPineLodGeometry(): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(2.3, 8.5, 6);
  cone.translate(0, 6.0, 0);
  const trunk = new THREE.CylinderGeometry(0.32, 0.44, 3.2, 5);
  trunk.translate(0, 1.6, 0);
  const geo = BufferGeometryUtils.mergeGeometries([cone, trunk]);
  cone.dispose();
  trunk.dispose();
  return geo;
}

function createSpruceLodGeometry(): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(2.0, 10.5, 6);
  cone.translate(0, 7.0, 0);
  const trunk = new THREE.CylinderGeometry(0.3, 0.42, 3.6, 5);
  trunk.translate(0, 1.8, 0);
  const geo = BufferGeometryUtils.mergeGeometries([cone, trunk]);
  cone.dispose();
  trunk.dispose();
  return geo;
}

function createBambooLodGeometry(): THREE.BufferGeometry {
  const c1 = new THREE.CylinderGeometry(0.5, 0.9, 7.5, 5);
  c1.translate(0, 3.75, 0);
  const c2 = new THREE.CylinderGeometry(0.4, 0.75, 6.2, 5);
  c2.translate(0.5, 3.1, 0.3);
  const geo = BufferGeometryUtils.mergeGeometries([c1, c2]);
  c1.dispose();
  c2.dispose();
  return geo;
}

function createBirchLodGeometry(): THREE.BufferGeometry {
  const canopy = new THREE.DodecahedronGeometry(2.4, 0);
  const indCanopy = canopy.index ? canopy : BufferGeometryUtils.mergeVertices(canopy);
  indCanopy.translate(0, 7.2, 0);
  const trunk = new THREE.CylinderGeometry(0.3, 0.4, 4.2, 5);
  trunk.translate(0, 2.1, 0);
  const geo = BufferGeometryUtils.mergeGeometries([indCanopy, trunk]);
  canopy.dispose();
  if (indCanopy !== canopy) indCanopy.dispose();
  trunk.dispose();
  return geo;
}

function createLodMaterials(): Record<TreeAssetSpec['id'], THREE.MeshStandardMaterial> {
  return {
    pine_tree: new THREE.MeshStandardMaterial({
      color: '#1a3322',
      roughness: 0.88,
      metalness: 0.04,
    }),
    spruce: new THREE.MeshStandardMaterial({
      color: '#162e21',
      roughness: 0.88,
      metalness: 0.04,
    }),
    bamboo_bush: new THREE.MeshStandardMaterial({
      color: '#34552b',
      roughness: 0.85,
      metalness: 0.03,
    }),
    birch_tree: new THREE.MeshStandardMaterial({
      color: '#3d582f',
      roughness: 0.86,
      metalness: 0.04,
    }),
  };
}

function createTougeAsphaltTextures(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  cCtx.fillStyle = '#1b1d22';
  cCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 18 + Math.floor(Math.random() * 24);
    cCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    cCtx.fillRect(x, y, 1.5, 1.5);
  }

  const lane1Grad = cCtx.createLinearGradient(size * 0.18, 0, size * 0.42, 0);
  lane1Grad.addColorStop(0, 'rgba(8,9,11,0)');
  lane1Grad.addColorStop(0.5, 'rgba(8,9,11,0.34)');
  lane1Grad.addColorStop(1, 'rgba(8,9,11,0)');
  cCtx.fillStyle = lane1Grad;
  cCtx.fillRect(0, 0, size, size);

  const lane2Grad = cCtx.createLinearGradient(size * 0.58, 0, size * 0.82, 0);
  lane2Grad.addColorStop(0, 'rgba(8,9,11,0)');
  lane2Grad.addColorStop(0.5, 'rgba(8,9,11,0.34)');
  lane2Grad.addColorStop(1, 'rgba(8,9,11,0)');
  cCtx.fillStyle = lane2Grad;
  cCtx.fillRect(0, 0, size, size);

  // Crisp white outer touge edge lines
  cCtx.fillStyle = '#e5e7eb';
  cCtx.fillRect(size * 0.085, 0, size * 0.022, size);
  cCtx.fillRect(size * 0.893, 0, size * 0.022, size);

  // Japanese-style dashed amber/orange center line
  cCtx.fillStyle = '#f59e0b';
  cCtx.fillRect(size * 0.492, size * 0.08, size * 0.016, size * 0.36);
  cCtx.fillRect(size * 0.492, size * 0.58, size * 0.016, size * 0.36);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(165,165,165)';
  rCtx.fillRect(0, 0, size, size);

  const rLane1 = rCtx.createLinearGradient(size * 0.15, 0, size * 0.44, 0);
  rLane1.addColorStop(0, 'rgba(72,72,72,0)');
  rLane1.addColorStop(0.5, 'rgba(72,72,72,0.85)');
  rLane1.addColorStop(1, 'rgba(72,72,72,0)');
  rCtx.fillStyle = rLane1;
  rCtx.fillRect(0, 0, size, size);

  const rLane2 = rCtx.createLinearGradient(size * 0.56, 0, size * 0.85, 0);
  rLane2.addColorStop(0, 'rgba(72,72,72,0)');
  rLane2.addColorStop(0.5, 'rgba(72,72,72,0.85)');
  rLane2.addColorStop(1, 'rgba(72,72,72,0)');
  rCtx.fillStyle = rLane2;
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 90 + Math.floor(Math.random() * 95);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, roughnessMap };
}

function createHighway4LaneTextures(maxAnisotropy: number) {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#191b20';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 18 + Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Polished tire tracks across all 4 highway lanes
  const laneCenters = [0.16, 0.38, 0.62, 0.84];
  for (const lc of laneCenters) {
    const grad = ctx.createLinearGradient(w * (lc - 0.08), 0, w * (lc + 0.08), 0);
    grad.addColorStop(0, 'rgba(8,9,11,0)');
    grad.addColorStop(0.5, 'rgba(8,9,11,0.34)');
    grad.addColorStop(1, 'rgba(8,9,11,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // Crisp solid white outer highway shoulder lines (aligned with ~0.85m shoulders on 16.9m total width)
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(w * 0.048, 0, w * 0.012, h);
  ctx.fillRect(w * 0.94, 0, w * 0.012, h);

  // Double solid yellow center median lines
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(w * 0.489, 0, w * 0.008, h);
  ctx.fillRect(w * 0.503, 0, w * 0.008, h);

  // Dashed white lane dividers separating Lanes 1/2 (left) and Lanes 3/4 (right)
  ctx.fillStyle = '#e5e7eb';
  for (const divX of [0.27, 0.73]) {
    ctx.fillRect(w * (divX - 0.0045), h * 0.08, w * 0.009, h * 0.34);
    ctx.fillRect(w * (divX - 0.0045), h * 0.58, w * 0.009, h * 0.34);
  }

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  // Matching 4-lane roughness map
  const rc = document.createElement('canvas');
  rc.width = w;
  rc.height = h;
  const rCtx = rc.getContext('2d')!;
  rCtx.fillStyle = 'rgb(166,166,166)';
  rCtx.fillRect(0, 0, w, h);

  for (const lc of laneCenters) {
    const grad = rCtx.createLinearGradient(w * (lc - 0.08), 0, w * (lc + 0.08), 0);
    grad.addColorStop(0, 'rgba(72,72,72,0)');
    grad.addColorStop(0.5, 'rgba(72,72,72,0.82)');
    grad.addColorStop(1, 'rgba(72,72,72,0)');
    rCtx.fillStyle = grad;
    rCtx.fillRect(0, 0, w, h);
  }

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, roughnessMap };
}

function createCheckeredBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#111318';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createYForkOverheadSignTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Highway green signboard
  ctx.fillStyle = '#0f3d28';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);

  // Center vertical divider
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(508, 22, 8, 212);

  // Left fork notice (Closed)
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LEFT FORK CLOSED', 256, 98);
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('✕  DO NOT ENTER', 256, 168);

  // Right fork direction (Touge Climb)
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('BAMBOO TOUGE CLIMB', 768, 98);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('KEEP RIGHT  ↱', 768, 174);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBarricadeStripeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f8fafc';
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 96, 128);
    ctx.lineTo(x + 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBrakeMarkerTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.strokeRect(8, 8, 240, 240);

  // Red diagonal warning stripes across bottom 56px
  ctx.fillStyle = '#dc2626';
  for (let x = -28; x < 280; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 196);
    ctx.lineTo(x + 18, 196);
    ctx.lineTo(x + 32, 246);
    ctx.lineTo(x + 14, 246);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 112px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 105);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared terrain cross-section elevation relative to road centerline so
 * terrain vertices and instanced forest trunks always align cleanly.
 */
function computeTerrainDy(
  samp: TrackSample,
  absLat: number,
  side: -1 | 1,
  forkBaseY: number,
): number {
  const edge = samp.halfWidth;
  if (absLat <= edge + 0.05) return -0.06;

  const distOut = absLat - edge;
  const wave =
    Math.sin(samp.s * 0.018 + (side < 0 ? 3 : 6) * 1.4) * 3.2 +
    Math.cos(samp.s * 0.045) * 1.2;

  const tunnelWallMask =
    1 - THREE.MathUtils.smoothstep(samp.s, TOUGE_CONFIG.tunnelEndS - 10, TOUGE_CONFIG.tunnelEndS + 55);
  const valleyFlatMask = samp.highwayFactor;

  // Flatten left hillside around Y-Connector down to the flat valley spur Y so rising road terrain never buries the left spur
  const forkZoneMask =
    side < 0
      ? THREE.MathUtils.smoothstep(samp.s, TOUGE_CONFIG.yForkS - 25, TOUGE_CONFIG.yForkS + 18) *
        (1 - THREE.MathUtils.smoothstep(samp.s, TOUGE_CONFIG.yForkS + 195, TOUGE_CONFIG.yForkS + 285))
      : 0;

  // Gentle forested slopes on both sides so dense woods stay visible everywhere around the touge
  let mountainDy: number;
  if (side < 0) {
    mountainDy = Math.pow(distOut * 0.22, 1.2) * 2.25 + wave * 0.48 - 0.14;
  } else {
    const gentleSlope = -Math.pow(distOut * 0.16, 1.08) * 1.15 + wave * 0.52 - 0.18;
    const ridgeRise = Math.pow(distOut * 0.25, 1.2) * 2.9 + 1.4;
    mountainDy = THREE.MathUtils.lerp(gentleSlope, ridgeRise, tunnelWallMask);
  }

  // Flat valley floor embankments beside the 4-lane highway
  const valleyDy =
    Math.pow(distOut * 0.16, 1.06) * (side < 0 ? 0.68 : 0.42) + wave * 0.2 - 0.12;

  const baseDy = THREE.MathUtils.lerp(mountainDy, valleyDy, valleyFlatMask);
  if (forkZoneMask <= 0.001) return baseDy;

  const distBlend = THREE.MathUtils.smoothstep(distOut, 2.2, 16.0);
  const spurFloorDy = forkBaseY - samp.position.y - 0.16;
  return THREE.MathUtils.lerp(baseDy, spurFloorDy, forkZoneMask * distBlend);
}

export class TougeWorld {
  public readonly group = new THREE.Group();
  public readonly nightEmissives: THREE.MeshStandardMaterial[] = [];
  private readonly disposables: { dispose: () => void }[] = [];
  private forestChunks: ForestChunk[] = [];
  private highwayPoolMats: THREE.MeshBasicMaterial[] = [];
  private valleyLightsMat: THREE.PointsMaterial | null = null;

  // Pooled zero-GC particle system for rear tire slip smoke & Armco guardrail sparks
  private readonly maxParticles = 180;
  private fxPositions!: Float32Array;
  private fxColors!: Float32Array;
  private fxVel!: Float32Array;
  private fxLife!: Float32Array;
  private fxMaxLife!: Float32Array;
  private fxPosAttr!: THREE.BufferAttribute;
  private fxColAttr!: THREE.BufferAttribute;
  private fxCursor = 0;
  private fxEmitAccum = 0;

  /**
   * Dynamically stream visible tree chunks within 450m of player, cull all distant chunks.
   * Eliminates >85% of tree vertex & draw call GPU load across the 8.1 km mountain pass.
   */
  public updateActiveChunks(playerTrackS: number): void {
    const activeRadius = 450;
    for (let i = 0; i < this.forestChunks.length; i++) {
      const chunk = this.forestChunks[i];
      chunk.group.visible = Math.abs(chunk.centerS - playerTrackS) <= activeRadius;
    }
  }

  constructor(
    track: TougeTrack,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
  ) {
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tougeTex = createTougeAsphaltTextures(maxAniso);
    const highwayTex = createHighway4LaneTextures(maxAniso);
    this.disposables.push(
      tougeTex.colorMap,
      tougeTex.roughnessMap,
      highwayTex.colorMap,
      highwayTex.roughnessMap,
    );

    this.buildRoadAndTerrain(track, tougeTex, highwayTex);
    this.buildApexKerbs(track);
    this.buildYForkJunction(track, tougeTex, isSoftwareGl);
    this.buildBehindStartTunnel(track);
    this.buildGuardrails(track, isSoftwareGl);
    this.buildCatEyesAndChevrons(track);
    this.buildHighwayStreetlights(track);
    this.buildValleyNightLights(track);
    this.buildGantries(track);
    this.setupFxParticles();
  }

  private buildRoadAndTerrain(
    track: TougeTrack,
    tougeTex: { colorMap: THREE.Texture; roughnessMap: THREE.Texture },
    highwayTex: { colorMap: THREE.Texture; roughnessMap: THREE.Texture },
  ) {
    const samples = track.samples;
    const count = samples.length;

    // 1. Continuous Variable-Width Asphalt Ribbon (2-Lane Touge <-> 4-Lane Highway <-> Right Y-Climb)
    const roadPositions = new Float32Array(count * 2 * 3);
    const roadNormals = new Float32Array(count * 2 * 3);
    const roadUvs = new Float32Array(count * 2 * 2);
    const roadIndices: number[] = [];

    for (let i = 0; i < count; i++) {
      const s = samples[i];
      const hw = s.halfWidth;
      const leftX = s.position.x - s.right.x * hw;
      const leftY = s.position.y - s.right.y * hw;
      const leftZ = s.position.z - s.right.z * hw;

      const rightX = s.position.x + s.right.x * hw;
      const rightY = s.position.y + s.right.y * hw;
      const rightZ = s.position.z + s.right.z * hw;

      const vIdx = i * 2;
      roadPositions[vIdx * 3] = leftX;
      roadPositions[vIdx * 3 + 1] = leftY;
      roadPositions[vIdx * 3 + 2] = leftZ;

      roadPositions[(vIdx + 1) * 3] = rightX;
      roadPositions[(vIdx + 1) * 3 + 1] = rightY;
      roadPositions[(vIdx + 1) * 3 + 2] = rightZ;

      roadNormals[vIdx * 3] = s.up.x;
      roadNormals[vIdx * 3 + 1] = s.up.y;
      roadNormals[vIdx * 3 + 2] = s.up.z;

      roadNormals[(vIdx + 1) * 3] = s.up.x;
      roadNormals[(vIdx + 1) * 3 + 1] = s.up.y;
      roadNormals[(vIdx + 1) * 3 + 2] = s.up.z;

      const vCoord = s.s / 14;
      roadUvs[vIdx * 2] = 0;
      roadUvs[vIdx * 2 + 1] = vCoord;
      roadUvs[(vIdx + 1) * 2] = 1;
      roadUvs[(vIdx + 1) * 2 + 1] = vCoord;
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.BufferAttribute(roadUvs, 2));

    // Partition contiguous triangle groups cleanly between 2-lane Touge (mat 0) and 4-lane Highway (mat 1)
    let groupStart = 0;
    let currentMatIdx = samples[0].roadStyle === 'highway' ? 1 : 0;

    for (let i = 0; i < count - 1; i++) {
      const matIdx = samples[i].roadStyle === 'highway' ? 1 : 0;
      if (matIdx !== currentMatIdx) {
        const groupCount = roadIndices.length - groupStart;
        if (groupCount > 0) {
          roadGeo.addGroup(groupStart, groupCount, currentMatIdx);
        }
        groupStart = roadIndices.length;
        currentMatIdx = matIdx;
      }
      const vIdx = i * 2;
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      roadIndices.push(a, b, c, b, d, c);
    }
    if (roadIndices.length > groupStart) {
      roadGeo.addGroup(groupStart, roadIndices.length - groupStart, currentMatIdx);
    }
    roadGeo.setIndex(roadIndices);

    const tougeRoadMat = new THREE.MeshStandardMaterial({
      map: tougeTex.colorMap,
      roughnessMap: tougeTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.26,
    });
    const highwayRoadMat = new THREE.MeshStandardMaterial({
      map: highwayTex.colorMap,
      roughnessMap: highwayTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.26,
    });

    const roadMesh = new THREE.Mesh(roadGeo, [tougeRoadMat, highwayRoadMat]);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
    this.disposables.push(roadGeo, tougeRoadMat, highwayRoadMat);

    // 2. Sculpted Forested Hillsides, Valleys & Gorge Skirts dynamically matched to sample.halfWidth
    const cols = 10;
    const terrainStep = 2;
    const rows = Math.ceil(count / terrainStep);

    const tPos = new Float32Array(rows * cols * 3);
    const tColors = new Float32Array(rows * cols * 3);
    const tIndices: number[] = [];

    const colRock = new THREE.Color('#272c27');
    const colForest = new THREE.Color('#1a2b1c');
    const colMoss = new THREE.Color('#273923');
    const colShoulder = new THREE.Color('#2f3335');
    const tmpColor = new THREE.Color();

    const forkBaseY = track.sampleAt(TOUGE_CONFIG.yForkS).position.y;

    for (let r = 0; r < rows; r++) {
      const sIdx = Math.min(count - 1, r * terrainStep);
      const samp = samples[sIdx];
      const hw = samp.halfWidth;
      const rowOffsets = [
        -(hw + 125),
        -(hw + 58),
        -(hw + 19),
        -(hw + 2.4),
        -(hw - 0.1),
        hw - 0.1,
        hw + 2.4,
        hw + 19,
        hw + 58,
        hw + 125,
      ];

      for (let c = 0; c < cols; c++) {
        const lat = rowOffsets[c];
        const absLat = Math.abs(lat);
        const side: -1 | 1 = lat < 0 ? -1 : 1;
        const dy = computeTerrainDy(samp, absLat, side, forkBaseY);

        const idx = (r * cols + c) * 3;
        const roadPlaneY = samp.position.y + samp.right.y * lat;
        tPos[idx] = samp.position.x + samp.right.x * lat;
        tPos[idx + 1] = roadPlaneY + dy;
        tPos[idx + 2] = samp.position.z + samp.right.z * lat;

        if (absLat < hw + 2.6) {
          tmpColor.copy(colShoulder);
        } else if (lat < 0 && absLat > hw + 22 && samp.highwayFactor < 0.5) {
          tmpColor.copy(colRock).lerp(colForest, 0.55 + 0.25 * Math.sin(samp.s * 0.03));
        } else {
          tmpColor.copy(colForest).lerp(colMoss, 0.4 + 0.3 * Math.cos(samp.s * 0.025 + c));
        }
        tColors[idx] = tmpColor.r;
        tColors[idx + 1] = tmpColor.g;
        tColors[idx + 2] = tmpColor.b;
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        if (c === 4) continue;
        const a = r * cols + c;
        const b = r * cols + c + 1;
        const d = (r + 1) * cols + c;
        const e = (r + 1) * cols + c + 1;
        tIndices.push(a, b, d, b, e, d);
      }
    }

    const terrainGeo = new THREE.BufferGeometry();
    terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
    terrainGeo.setIndex(tIndices);
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
    this.disposables.push(terrainGeo, terrainMat);
  }

  /**
   * Builds the special Y-Connector highway split:
   * - Overhead Highway Sign Gantry ("LEFT FORK CLOSED | BAMBOO TOUGE CLIMB KEEP RIGHT")
   * - 240m paved 2-lane Left Spur diverging left with guardrails
   * - Angled orange/white reflective closure barricades & amber directional chevrons
   *   channeling the driver smoothly into the right climbing fork.
   */
  private buildYForkJunction(
    track: TougeTrack,
    tougeTex: { colorMap: THREE.Texture; roughnessMap: THREE.Texture },
    isSoftwareGl: boolean,
  ) {
    const spur = track.leftSpurSamples;
    if (spur.length < 4) return;

    // 1. Left Spur 2-Lane Asphalt Ribbon
    const count = spur.length;
    const pos = new Float32Array(count * 2 * 3);
    const norm = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i < count; i++) {
      const s = spur[i];
      const hw = s.halfWidth;
      const vIdx = i * 2;
      pos[vIdx * 3] = s.position.x - s.right.x * hw;
      pos[vIdx * 3 + 1] = s.position.y;
      pos[vIdx * 3 + 2] = s.position.z - s.right.z * hw;

      pos[(vIdx + 1) * 3] = s.position.x + s.right.x * hw;
      pos[(vIdx + 1) * 3 + 1] = s.position.y;
      pos[(vIdx + 1) * 3 + 2] = s.position.z + s.right.z * hw;

      norm[vIdx * 3] = s.up.x;
      norm[vIdx * 3 + 1] = s.up.y;
      norm[vIdx * 3 + 2] = s.up.z;
      norm[(vIdx + 1) * 3] = s.up.x;
      norm[(vIdx + 1) * 3 + 1] = s.up.y;
      norm[(vIdx + 1) * 3 + 2] = s.up.z;

      const vCoord = s.s / 14;
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = vCoord;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = vCoord;

      if (i < count - 1) {
        indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 1, vIdx + 3, vIdx + 2);
      }
    }

    const spurGeo = new THREE.BufferGeometry();
    spurGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    spurGeo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    spurGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    spurGeo.setIndex(indices);

    const spurMat = new THREE.MeshStandardMaterial({
      map: tougeTex.colorMap,
      roughnessMap: tougeTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.25,
    });
    const spurMesh = new THREE.Mesh(spurGeo, spurMat);
    spurMesh.receiveShadow = true;
    this.group.add(spurMesh);
    this.disposables.push(spurGeo, spurMat);

    // 2. Left Spur Guardrails (Outer left starts seamlessly at yForkS; inner right starts past gore apex)
    const railMat = new THREE.MeshStandardMaterial({
      color: '#b4bac2',
      metalness: 0.72,
      roughness: 0.34,
      side: THREE.DoubleSide,
    });
    this.disposables.push(railMat);

    const buildSpurRail = (startSampleIdx: number, side: -1 | 1) => {
      const railStep = 2;
      const pts: TrackSample[] = [];
      for (let i = startSampleIdx; i < spur.length; i += railStep) {
        pts.push(spur[i]);
      }
      if (pts.length < 2) return;

      const rPos = new Float32Array(pts.length * 2 * 3);
      const rNorm = new Float32Array(pts.length * 2 * 3);
      const rInd: number[] = [];

      for (let i = 0; i < pts.length; i++) {
        const s = pts[i];
        const lat = (s.halfWidth + 0.08) * side;
        const px = s.position.x + s.right.x * lat;
        const py = s.position.y + 0.56;
        const pz = s.position.z + s.right.z * lat;

        const vIdx = i * 2;
        rPos[vIdx * 3] = px;
        rPos[vIdx * 3 + 1] = py - 0.16;
        rPos[vIdx * 3 + 2] = pz;
        rPos[(vIdx + 1) * 3] = px;
        rPos[(vIdx + 1) * 3 + 1] = py + 0.16;
        rPos[(vIdx + 1) * 3 + 2] = pz;

        rNorm[vIdx * 3] = -s.right.x * side;
        rNorm[vIdx * 3 + 1] = 0;
        rNorm[vIdx * 3 + 2] = -s.right.z * side;
        rNorm[(vIdx + 1) * 3] = -s.right.x * side;
        rNorm[(vIdx + 1) * 3 + 1] = 0;
        rNorm[(vIdx + 1) * 3 + 2] = -s.right.z * side;

        if (i < pts.length - 1) {
          const a = vIdx;
          const b = vIdx + 1;
          const c = vIdx + 2;
          const d = vIdx + 3;
          if (side === 1) rInd.push(a, c, b, b, c, d);
          else rInd.push(a, b, c, b, d, c);
        }
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      rg.setAttribute('normal', new THREE.BufferAttribute(rNorm, 3));
      rg.setIndex(rInd);
      const rm = new THREE.Mesh(rg, railMat);
      rm.castShadow = !isSoftwareGl;
      rm.receiveShadow = true;
      this.group.add(rm);
      this.disposables.push(rg);
    };

    buildSpurRail(0, -1);  // Left edge continuous from highway
    buildSpurRail(19, 1);  // Inner right edge starts past V-split nose (d >= 38m)

    // 3. Angled Reflective Closure Barricades & Keep-Right Chevrons blocking the Left Fork
    const stripeTex = createBarricadeStripeTexture();
    const barrierMat = new THREE.MeshStandardMaterial({
      map: stripeTex,
      emissiveMap: stripeTex,
      emissive: new THREE.Color('#ff7a1a'),
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    this.nightEmissives.push(barrierMat, beaconMat);

    // Place diagonal lane-closure gates guiding smoothly from highway left edge -> gore island nose
    const gateGeo = new THREE.BoxGeometry(3.4, 0.95, 0.28);
    const beaconGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.24, 8);
    const gateCount = 6;
    for (let i = 0; i < gateCount; i++) {
      const t = i / (gateCount - 1);
      const samp = track.sampleAt(TOUGE_CONFIG.yForkS + 6 + t * 34);
      const lat = -(samp.halfWidth - 0.35);
      const yaw = Math.atan2(samp.tangent.x, samp.tangent.z) + 0.32;

      const gate = new THREE.Mesh(gateGeo, barrierMat);
      gate.position.set(
        samp.position.x + samp.right.x * lat,
        samp.position.y + 0.52,
        samp.position.z + samp.right.z * lat,
      );
      gate.rotation.y = yaw;
      gate.castShadow = !isSoftwareGl;
      this.group.add(gate);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(gate.position.x, gate.position.y + 0.62, gate.position.z);
      this.group.add(beacon);
    }

    // Place full roadblock barricades + beacons across the mouth of the closed Left Spur
    const spurMouthIdx = Math.min(spur.length - 1, Math.round(46 / track.stepSize));
    const spurMouthSamp = spur[spurMouthIdx];
    const spurYaw = Math.atan2(spurMouthSamp.tangent.x, spurMouthSamp.tangent.z);
    for (const blockLat of [-2.85, 0, 2.85]) {
      const gate = new THREE.Mesh(gateGeo, barrierMat);
      gate.position.set(
        spurMouthSamp.position.x + spurMouthSamp.right.x * blockLat,
        spurMouthSamp.position.y + 0.52,
        spurMouthSamp.position.z + spurMouthSamp.right.z * blockLat,
      );
      gate.rotation.y = spurYaw;
      gate.castShadow = !isSoftwareGl;
      this.group.add(gate);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(gate.position.x, gate.position.y + 0.62, gate.position.z);
      this.group.add(beacon);
    }

    // Yellow/black impact attenuator cushion right at the Y-split V-nose
    const noseSamp = track.sampleAt(TOUGE_CONFIG.yForkS + 38);
    const noseGeo = new THREE.CylinderGeometry(0.55, 0.72, 1.05, 8);
    const noseMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      emissive: '#ca8a04',
      emissiveIntensity: 0.2,
      roughness: 0.4,
    });
    this.nightEmissives.push(noseMat);
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.position.set(
      noseSamp.position.x - noseSamp.right.x * (noseSamp.halfWidth + 0.08),
      noseSamp.position.y + 0.55,
      noseSamp.position.z - noseSamp.right.z * (noseSamp.halfWidth + 0.08),
    );
    this.group.add(noseMesh);

    // 4. Overhead Highway Y-Junction Warning Sign Gantry 115m before the Y-split
    const signSamp = track.sampleAt(TOUGE_CONFIG.yForkS - 115);
    const signTex = createYForkOverheadSignTexture();
    const span = signSamp.halfWidth * 2 + 1.4;
    const gantryGroup = new THREE.Group();
    gantryGroup.position.copy(signSamp.position);
    gantryGroup.rotation.y = Math.atan2(signSamp.tangent.x, signSamp.tangent.z);

    const pillarGeo = new THREE.BoxGeometry(0.36, 6.4, 0.36);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.32 });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-span / 2, 3.2, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(span / 2, 3.2, 0);

    const beamGeo = new THREE.BoxGeometry(span + 0.6, 0.34, 0.34);
    const beam = new THREE.Mesh(beamGeo, pillarMat);
    beam.position.set(0, 6.2, 0);

    const boardGeo = new THREE.BoxGeometry(10.8, 2.5, 0.22);
    const boardMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.22,
      roughness: 0.35,
    });
    this.nightEmissives.push(boardMat);
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, 5.9, 0);

    gantryGroup.add(leftP, rightP, beam, board);
    this.group.add(gantryGroup);

    this.disposables.push(
      stripeTex,
      barrierMat,
      beaconMat,
      gateGeo,
      beaconGeo,
      noseGeo,
      noseMat,
      signTex,
      pillarGeo,
      pillarMat,
      beamGeo,
      boardGeo,
      boardMat,
    );
  }

  private buildGuardrails(track: TougeTrack, isSoftwareGl: boolean) {
    const samples = track.samples;
    const step = 2; // every 4m

    const railMat = new THREE.MeshStandardMaterial({
      color: '#b4bac2',
      metalness: 0.72,
      roughness: 0.34,
      side: THREE.DoubleSide,
    });
    this.disposables.push(railMat);

    const buildRailRange = (startIdx: number, endIdx: number, side: -1 | 1) => {
      const pts: TrackSample[] = [];
      for (let i = startIdx; i <= endIdx; i += step) {
        pts.push(samples[i]);
      }
      if (pts.length < 2) return;

      const railGeo = new THREE.BufferGeometry();
      const posArr = new Float32Array(pts.length * 2 * 3);
      const normArr = new Float32Array(pts.length * 2 * 3);
      const indices: number[] = [];

      for (let i = 0; i < pts.length; i++) {
        const s = pts[i];
        const railOffset = s.halfWidth + 0.08;
        const px = s.position.x + s.right.x * railOffset * side;
        const py = s.position.y + s.right.y * railOffset * side + 0.56;
        const pz = s.position.z + s.right.z * railOffset * side;

        const vIdx = i * 2;
        posArr[vIdx * 3] = px;
        posArr[vIdx * 3 + 1] = py - 0.16;
        posArr[vIdx * 3 + 2] = pz;

        posArr[(vIdx + 1) * 3] = px;
        posArr[(vIdx + 1) * 3 + 1] = py + 0.16;
        posArr[(vIdx + 1) * 3 + 2] = pz;

        normArr[vIdx * 3] = -s.right.x * side;
        normArr[vIdx * 3 + 1] = 0;
        normArr[vIdx * 3 + 2] = -s.right.z * side;
        normArr[(vIdx + 1) * 3] = -s.right.x * side;
        normArr[(vIdx + 1) * 3 + 1] = 0;
        normArr[(vIdx + 1) * 3 + 2] = -s.right.z * side;

        if (i < pts.length - 1) {
          const a = vIdx;
          const b = vIdx + 1;
          const c = vIdx + 2;
          const d = vIdx + 3;
          if (side === 1) indices.push(a, c, b, b, c, d);
          else indices.push(a, b, c, b, d, c);
        }
      }
      railGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      railGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      railGeo.setIndex(indices);

      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.castShadow = !isSoftwareGl;
      railMesh.receiveShadow = true;
      this.group.add(railMesh);
      this.disposables.push(railGeo);
    };

    const yForkIdx = Math.floor(TOUGE_CONFIG.yForkS / track.stepSize);
    const goreApexIdx = Math.min(samples.length - 2, yForkIdx + Math.round(38 / track.stepSize));

    // Continuous right guardrail along entire route
    buildRailRange(0, samples.length - 1, 1);

    // Left guardrail breaks cleanly at the Y-Connector mouth (continues onto left spur & restarts at gore apex)
    buildRailRange(0, yForkIdx, -1);
    buildRailRange(goreApexIdx, samples.length - 1, -1);

    // Instanced guardrail posts every 8m
    const postGeo = new THREE.BoxGeometry(0.11, 0.76, 0.11);
    const postMat = new THREE.MeshStandardMaterial({
      color: '#6b7280',
      metalness: 0.65,
      roughness: 0.45,
    });
    const postSpacing = 4; // every 8m
    const postCount = Math.floor(samples.length / postSpacing) * 2 + track.leftSpurSamples.length;
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
    postInst.castShadow = false;
    const dummy = new THREE.Object3D();
    let idx = 0;

    for (let i = 0; i < samples.length - postSpacing; i += postSpacing) {
      const s = samples[i];
      const railOffset = s.halfWidth + 0.08;
      for (const side of [-1, 1] as const) {
        // Skip inner-left posts inside the open Y-connector gore zone (yForkS .. yForkS + 38m)
        if (side === -1 && s.s > TOUGE_CONFIG.yForkS && s.s < TOUGE_CONFIG.yForkS + 38) {
          continue;
        }
        if (idx >= postCount) break;
        dummy.position.set(
          s.position.x + s.right.x * (railOffset + 0.09) * side,
          s.position.y + s.right.y * (railOffset + 0.09) * side + 0.35,
          s.position.z + s.right.z * (railOffset + 0.09) * side,
        );
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx++, dummy.matrix);
      }
    }

    // Guardrail posts along Left Y-Spur
    for (let i = 4; i < track.leftSpurSamples.length; i += postSpacing) {
      const s = track.leftSpurSamples[i];
      const railOffset = s.halfWidth + 0.08;
      for (const side of [-1, 1] as const) {
        if (side === 1 && s.s < 38) continue;
        if (idx >= postCount) break;
        dummy.position.set(
          s.position.x + s.right.x * (railOffset + 0.09) * side,
          s.position.y + 0.35,
          s.position.z + s.right.z * (railOffset + 0.09) * side,
        );
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx++, dummy.matrix);
      }
    }

    postInst.count = idx;
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    this.group.add(postInst);
    this.disposables.push(postGeo, postMat);
  }

  private buildCatEyesAndChevrons(track: TougeTrack) {
    const studGeo = new THREE.BoxGeometry(0.14, 0.05, 0.22);
    const studMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.4,
    });
    this.nightEmissives.push(studMat);

    const studStep = 8; // every 16m
    const maxStuds = Math.floor(track.samples.length / studStep) * 2;
    const studInst = new THREE.InstancedMesh(studGeo, studMat, maxStuds);
    const dummy = new THREE.Object3D();
    let idx = 0;

    for (let i = 0; i < track.samples.length; i += studStep) {
      const s = track.samples[i];
      const studOffset = s.halfWidth - TOUGE_CONFIG.shoulderWidth - 0.15;
      for (const side of [-1, 1]) {
        if (idx >= maxStuds) break;
        const lat = studOffset * side;
        dummy.position.set(
          s.position.x + s.right.x * lat,
          s.position.y + s.right.y * lat + 0.025,
          s.position.z + s.right.z * lat,
        );
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.updateMatrix();
        studInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    studInst.count = idx;
    studInst.instanceMatrix.needsUpdate = true;
    studInst.computeBoundingSphere();
    this.group.add(studInst);
    this.disposables.push(studGeo, studMat);

    if (track.turnSigns.length > 0) {
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 128;
      signCanvas.height = 128;
      const ctx = signCanvas.getContext('2d')!;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(32, 16);
      ctx.lineTo(84, 64);
      ctx.lineTo(32, 112);
      ctx.lineTo(58, 112);
      ctx.lineTo(108, 64);
      ctx.lineTo(58, 16);
      ctx.closePath();
      ctx.fill();

      const signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#ffb703'),
        emissiveIntensity: 0.2,
        roughness: 0.3,
      });
      this.nightEmissives.push(signMat);

      const signGeo = new THREE.BoxGeometry(0.95, 0.95, 0.08);
      const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.6, roughness: 0.4 });

      const signInst = new THREE.InstancedMesh(signGeo, signMat, track.turnSigns.length);
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, track.turnSigns.length);

      track.turnSigns.forEach((ts, i) => {
        const samp = track.sampleAt(ts.s);
        const lat = (samp.halfWidth + 0.55) * ts.side;
        const yaw = Math.atan2(samp.tangent.x, samp.tangent.z);

        dummy.position.set(
          samp.position.x + samp.right.x * lat,
          samp.position.y + samp.right.y * lat + 1.55,
          samp.position.z + samp.right.z * lat,
        );
        dummy.rotation.set(0, yaw + (ts.direction === 'left' ? Math.PI : 0), 0);
        dummy.updateMatrix();
        signInst.setMatrixAt(i, dummy.matrix);

        dummy.position.y -= 0.7;
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);
      });

      signInst.instanceMatrix.needsUpdate = true;
      signInst.computeBoundingSphere();
      poleInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      this.group.add(signInst, poleInst);
      this.disposables.push(signTex, signGeo, signMat, poleGeo, poleMat);
    }

    // 100m and 50m countdown brake marker boards before technical braking zones
    if (track.brakeMarkers.length > 0) {
      const b100Tex = createBrakeMarkerTexture('100');
      const b50Tex = createBrakeMarkerTexture('50');

      const makeBrakeMat = (tex: THREE.CanvasTexture) => {
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 0.18,
          roughness: 0.35,
        });
        this.nightEmissives.push(mat);
        return mat;
      };

      const b100Mat = makeBrakeMat(b100Tex);
      const b50Mat = makeBrakeMat(b50Tex);
      const boardGeo = new THREE.BoxGeometry(0.85, 0.85, 0.08);
      const boardPoleGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.8, 6);
      const boardPoleMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.4 });

      const b100Markers = track.brakeMarkers.filter((m) => m.distanceM === 100);
      const b50Markers = track.brakeMarkers.filter((m) => m.distanceM === 50);

      const placeMarkers = (markers: typeof track.brakeMarkers, mat: THREE.MeshStandardMaterial) => {
        if (markers.length === 0) return;
        const bInst = new THREE.InstancedMesh(boardGeo, mat, markers.length);
        const pInst = new THREE.InstancedMesh(boardPoleGeo, boardPoleMat, markers.length);

        markers.forEach((bm, i) => {
          const samp = track.sampleAt(bm.s);
          const lat = (samp.halfWidth + 0.65) * bm.side;
          const yaw = Math.atan2(samp.tangent.x, samp.tangent.z);

          dummy.position.set(
            samp.position.x + samp.right.x * lat,
            samp.position.y + samp.right.y * lat + 1.45,
            samp.position.z + samp.right.z * lat,
          );
          dummy.rotation.set(0, yaw, 0);
          dummy.updateMatrix();
          bInst.setMatrixAt(i, dummy.matrix);

          dummy.position.y -= 0.65;
          dummy.updateMatrix();
          pInst.setMatrixAt(i, dummy.matrix);
        });

        bInst.instanceMatrix.needsUpdate = true;
        bInst.computeBoundingSphere();
        pInst.instanceMatrix.needsUpdate = true;
        pInst.computeBoundingSphere();
        this.group.add(bInst, pInst);
        this.disposables.push(bInst.geometry, mat);
      };

      placeMarkers(b100Markers, b100Mat);
      placeMarkers(b50Markers, b50Mat);
      this.disposables.push(b100Tex, b50Tex, boardGeo, boardPoleGeo, boardPoleMat);
    }
  }

  private buildGantries(track: TougeTrack) {
    const checkerTex = createCheckeredBannerTexture();
    this.disposables.push(checkerTex);

    const makeGantry = (sDist: number, colorHex: string) => {
      const samp = track.sampleAt(sDist);
      const g = new THREE.Group();
      const span = samp.halfWidth * 2 + 0.6;

      const pillarGeo = new THREE.BoxGeometry(0.32, 5.4, 0.32);
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.7, roughness: 0.35 });
      const leftP = new THREE.Mesh(pillarGeo, pillarMat);
      leftP.position.set(-span / 2, 2.7, 0);
      const rightP = new THREE.Mesh(pillarGeo, pillarMat);
      rightP.position.set(span / 2, 2.7, 0);

      const barGeo = new THREE.BoxGeometry(span + 0.6, 1.05, 0.38);
      const barMat = new THREE.MeshStandardMaterial({
        map: checkerTex,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      this.nightEmissives.push(barMat);
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(0, 5.1, 0);

      g.add(leftP, rightP, bar);
      g.position.copy(samp.position);
      g.rotation.y = Math.atan2(samp.tangent.x, samp.tangent.z);
      this.group.add(g);
      this.disposables.push(pillarGeo, pillarMat, barGeo, barMat);
    };

    makeGantry(track.totalLength - 14, '#f59e0b');
  }

  private buildBehindStartTunnel(track: TougeTrack) {
    const startIdx = Math.max(0, Math.floor(TOUGE_CONFIG.tunnelStartS / track.stepSize));
    const endIdx = Math.min(track.samples.length - 1, Math.ceil(TOUGE_CONFIG.tunnelEndS / track.stepSize));
    if (endIdx <= startIdx + 2) return;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#34373d',
      roughness: 0.92,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#1f2321',
      roughness: 0.96,
      metalness: 0.02,
    });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffe0a3',
      emissive: '#ffaa33',
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });
    this.nightEmissives.push(lampMat);

    const archSteps = 10;
    const radiusX = TOUGE_CONFIG.totalHalfWidth + 0.55;
    const wallHeight = 5.4;
    const rows = endIdx - startIdx + 1;
    const cols = archSteps + 1;
    const pos = new Float32Array(rows * cols * 3);
    const indices: number[] = [];

    for (let r = 0; r < rows; r++) {
      const samp = track.samples[startIdx + r];
      for (let c = 0; c < cols; c++) {
        const theta = (c / archSteps) * Math.PI;
        const lat = Math.cos(theta) * radiusX;
        const height = 0.2 + Math.sin(theta) * wallHeight;
        const idx = (r * cols + c) * 3;
        pos[idx] = samp.position.x + samp.right.x * lat;
        pos[idx + 1] = samp.position.y + samp.right.y * lat + height;
        pos[idx + 2] = samp.position.z + samp.right.z * lat;
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = r * cols + c + 1;
        const d = (r + 1) * cols + c;
        const e = (r + 1) * cols + c + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const tunnelGeo = new THREE.BufferGeometry();
    tunnelGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tunnelGeo.setIndex(indices);
    tunnelGeo.computeVertexNormals();
    const tunnelMesh = new THREE.Mesh(tunnelGeo, concreteMat);
    tunnelMesh.receiveShadow = true;
    this.group.add(tunnelMesh);

    const mouthSamp = track.sampleAt(TOUGE_CONFIG.tunnelEndS);
    const mouthGroup = new THREE.Group();
    mouthGroup.position.copy(mouthSamp.position);
    mouthGroup.rotation.y = Math.atan2(mouthSamp.tangent.x, mouthSamp.tangent.z);

    const frameGeo = new THREE.BoxGeometry(radiusX * 2 + 4.5, 2.2, 2.0);
    const frameMesh = new THREE.Mesh(frameGeo, concreteMat);
    frameMesh.position.set(0, wallHeight + 0.65, 0);

    const colGeo = new THREE.BoxGeometry(2.4, wallHeight + 1.4, 2.0);
    const colL = new THREE.Mesh(colGeo, concreteMat);
    colL.position.set(-radiusX - 1.0, (wallHeight + 1.4) * 0.5, 0);
    const colR = new THREE.Mesh(colGeo, concreteMat);
    colR.position.set(radiusX + 1.0, (wallHeight + 1.4) * 0.5, 0);

    const rockGeo = new THREE.DodecahedronGeometry(26, 1);
    const rockMass = new THREE.Mesh(rockGeo, darkStoneMat);
    rockMass.scale.set(1.6, 0.72, 1.9);
    rockMass.position.set(0, wallHeight + 13.5, -24);

    mouthGroup.add(frameMesh, colL, colR, rockMass);
    this.group.add(mouthGroup);

    const backSamp = track.sampleAt(TOUGE_CONFIG.tunnelStartS + 4);
    const capGeo = new THREE.PlaneGeometry(radiusX * 2 + 1, wallHeight + 2);
    const capMat = new THREE.MeshBasicMaterial({ color: '#050608', side: THREE.DoubleSide });
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.position.set(backSamp.position.x, backSamp.position.y + wallHeight * 0.5, backSamp.position.z);
    capMesh.rotation.y = Math.atan2(backSamp.tangent.x, backSamp.tangent.z);
    this.group.add(capMesh);

    const lampGeo = new THREE.BoxGeometry(0.95, 0.14, 0.35);
    for (let s = TOUGE_CONFIG.tunnelStartS + 12; s <= TOUGE_CONFIG.tunnelEndS - 6; s += 16) {
      const ls = track.sampleAt(s);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(ls.position.x, ls.position.y + wallHeight - 0.15, ls.position.z);
      lamp.rotation.y = Math.atan2(ls.tangent.x, ls.tangent.z);
      this.group.add(lamp);
    }

    this.disposables.push(
      concreteMat,
      darkStoneMat,
      lampMat,
      tunnelGeo,
      frameGeo,
      colGeo,
      rockGeo,
      capGeo,
      capMat,
      lampGeo,
    );
  }

  /**
   * Loads Pine, Spruce, Bamboo, and Birch GLBs (zero Sakura) and populates:
   * - Dense Pine & Spruce mountain forests everywhere outside the road on Sector 1 + 4-Lane Highway
   * - Dense Bamboo & occasional Birch forest right after the Y-Connector right climb,
   *   gradually becoming rarer as Pine & Spruce take over toward the summit.
   */
  public async loadAndPopulateTrees(
    track: TougeTrack,
    isSoftwareGl: boolean,
    onTreeProgress: (loadedCount: number, total: number) => void,
  ) {
    const loader = new GLTFLoader();
    let completed = 0;

    let seed = 404040;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const loadTreeModel = async (spec: TreeAssetSpec) => {
      const gltf = await loader.loadAsync(`/api/assets/trees/${spec.id}`);
      const root = gltf.scene;
      root.updateMatrixWorld(true);

      const fullBox = new THREE.Box3().setFromObject(root);
      const fullSize = new THREE.Vector3();
      const fullCenter = new THREE.Vector3();
      fullBox.getSize(fullSize);
      fullBox.getCenter(fullCenter);

      const maxDim = Math.max(fullSize.y, 0.001);
      const scaleFactor = spec.targetHeightM / maxDim;

      const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
      const invOffset = new THREE.Matrix4().makeTranslation(-fullCenter.x, -fullBox.min.y, -fullCenter.z);
      const scaleMat = new THREE.Matrix4().makeScale(scaleFactor, scaleFactor, scaleFactor);
      const normMat = new THREE.Matrix4().multiplyMatrices(scaleMat, invOffset);

      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const geo = mesh.geometry.clone();
        const bakedMat = new THREE.Matrix4().multiplyMatrices(normMat, mesh.matrixWorld);
        geo.applyMatrix4(bakedMat);
        geo.computeVertexNormals();

        const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const mat = (rawMat as THREE.MeshStandardMaterial).clone();
        if (mat.map) {
          mat.alphaTest = Math.max(mat.alphaTest || 0, 0.35);
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
        }
        mat.roughness = Math.max(mat.roughness ?? 0.8, 0.72);
        parts.push({ geometry: geo, material: mat });
      });

      completed++;
      onTreeProgress(completed, TREE_SPECS.length);
      return { id: spec.id, parts };
    };

    const loadedTrees = await Promise.all(TREE_SPECS.map(loadTreeModel));

    // Build spatial hash grid of ALL road surfaces (main spline + left Y-spur) so zero trees ever clip road
    const cellSize = 24;
    interface RoadFootprint {
      x: number;
      z: number;
      clearR: number;
    }
    const roadGrid = new Map<string, RoadFootprint[]>();
    const addFootprint = (x: number, z: number, clearR: number) => {
      const cx = Math.floor(x / cellSize);
      const cz = Math.floor(z / cellSize);
      const key = `${cx},${cz}`;
      let list = roadGrid.get(key);
      if (!list) {
        list = [];
        roadGrid.set(key, list);
      }
      list.push({ x, z, clearR });
    };

    for (let i = 0; i < track.samples.length; i += 2) {
      const s = track.samples[i];
      addFootprint(s.position.x, s.position.z, s.halfWidth + 2.0);
    }
    for (let i = 0; i < track.leftSpurSamples.length; i += 2) {
      const s = track.leftSpurSamples[i];
      addFootprint(s.position.x, s.position.z, s.halfWidth + 2.0);
    }

    const isClearOfRoads = (wx: number, wz: number, extraMargin: number): boolean => {
      const cx = Math.floor(wx / cellSize);
      const cz = Math.floor(wz / cellSize);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = roadGrid.get(`${cx + ox},${cz + oz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const fp = list[k];
            const dx = wx - fp.x;
            const dz = wz - fp.z;
            const r = fp.clearR + extraMargin;
            if (dx * dx + dz * dz < r * r) return false;
          }
        }
      }
      return true;
    };

    // Build 250m spatial chunks along track distance s (-260m .. totalLength + 60m)
    const CHUNK_SIZE = 250;
    const startChunkS = -260;
    const totalChunks = Math.ceil((track.totalLength + 60 - startChunkS) / CHUNK_SIZE);
    this.forestChunks = [];

    interface ChunkData {
      chunk: ForestChunk;
      nearMatrices: Record<TreeAssetSpec['id'], THREE.Matrix4[]>;
      nearColors: Record<TreeAssetSpec['id'], THREE.Color[]>;
      farLodMatrices: Record<TreeAssetSpec['id'], THREE.Matrix4[]>;
      farLodColors: Record<TreeAssetSpec['id'], THREE.Color[]>;
    }

    const chunkDataList: ChunkData[] = [];
    for (let c = 0; c < totalChunks; c++) {
      const minS = startChunkS + c * CHUNK_SIZE;
      const maxS = minS + CHUNK_SIZE;
      const centerS = minS + CHUNK_SIZE * 0.5;
      const group = new THREE.Group();
      group.visible = false;
      this.group.add(group);
      const chunk: ForestChunk = { minS, maxS, centerS, group };
      this.forestChunks.push(chunk);

      chunkDataList.push({
        chunk,
        nearMatrices: { pine_tree: [], spruce: [], bamboo_bush: [], birch_tree: [] },
        nearColors: { pine_tree: [], spruce: [], bamboo_bush: [], birch_tree: [] },
        farLodMatrices: { pine_tree: [], spruce: [], bamboo_bush: [], birch_tree: [] },
        farLodColors: { pine_tree: [], spruce: [], bamboo_bush: [], birch_tree: [] },
      });
    }

    const getChunkDataForS = (trackS: number): ChunkData => {
      const idx = Math.max(0, Math.min(totalChunks - 1, Math.floor((trackS - startChunkS) / CHUNK_SIZE)));
      return chunkDataList[idx];
    };

    const pickSpeciesForLocation = (s: number, distOutsideEdge: number): TreeAssetSpec['id'] => {
      const r = rand();
      if (s < TOUGE_CONFIG.yForkS) {
        // First mountain touge + downhill + flat 4-lane highway: strictly dense Pine & Spruce forest
        return r < 0.54 ? 'pine_tree' : 'spruce';
      }

      // Second touge uphill climb after Y-Connector right turn:
      // Starts in dense Bamboo forest + occasional Birch, gradually thinning as Pine & Spruce take over
      const climbLen = Math.max(100, track.totalLength - TOUGE_CONFIG.yForkS);
      const climbProgress = THREE.MathUtils.clamp((s - TOUGE_CONFIG.yForkS) / climbLen, 0, 1);

      const bambooFade = 1 - THREE.MathUtils.smoothstep(climbProgress, 0.25, 0.78);
      const birchFade = 1 - THREE.MathUtils.smoothstep(climbProgress, 0.32, 0.85);

      const edgeBoost = distOutsideEdge < 20 ? 1.0 : 0.76;
      const bambooProb = 0.84 * bambooFade * edgeBoost;
      const birchProb = 0.14 * birchFade;

      if (r < bambooProb) return 'bamboo_bush';
      if (r < bambooProb + birchProb) return 'birch_tree';
      return rand() < 0.54 ? 'pine_tree' : 'spruce';
    };

    const dummy = new THREE.Object3D();
    const totalLen = track.totalLength;
    const forkBaseY = track.sampleAt(TOUGE_CONFIG.yForkS).position.y;
    const stepM = isSoftwareGl ? 15 : 7.0;

    const placeForestTree = (
      samp: TrackSample,
      side: -1 | 1,
      distOutsideEdge: number,
      isNearLayer: boolean,
    ) => {
      const absLat = samp.halfWidth + distOutsideEdge;
      const wx = samp.position.x + samp.right.x * absLat * side;
      const wz = samp.position.z + samp.right.z * absLat * side;
      const species = pickSpeciesForLocation(samp.s, distOutsideEdge);
      const canopyClear = species === 'bamboo_bush' ? 0.5 : 1.1;

      if (!isClearOfRoads(wx, wz, canopyClear)) return;

      const roadPlaneY = samp.position.y + samp.right.y * (absLat * side);
      const terrainDy = computeTerrainDy(samp, absLat, side, forkBaseY);
      const baseSink = species === 'bamboo_bush' ? 0.32 : 0.48;
      dummy.position.set(wx, roadPlaneY + terrainDy - baseSink, wz);

      const scaleVar =
        species === 'bamboo_bush' ? 0.85 + rand() * 0.5 : 0.86 + rand() * 0.52;
      dummy.scale.setScalar(scaleVar);
      dummy.rotation.set(
        (rand() - 0.5) * 0.07,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.07,
      );
      dummy.updateMatrix();

      const tint = 0.82 + rand() * 0.28;
      const color = new THREE.Color(tint, tint, tint);

      const targetChunk = getChunkDataForS(samp.s);
      // Trees <= 50m: detailed GLTF models (near roadside shadow casters)
      // Trees > 50m: lightweight low-poly cone/cylinder LOD models (no alpha test overdraw)
      if (distOutsideEdge <= 50) {
        targetChunk.nearMatrices[species].push(dummy.matrix.clone());
        targetChunk.nearColors[species].push(color);
      } else {
        targetChunk.farLodMatrices[species].push(dummy.matrix.clone());
        targetChunk.farLodColors[species].push(color);
      }
    };

    for (let s = TOUGE_CONFIG.tunnelEndS + 10; s < totalLen - 18; s += stepM) {
      const samp = track.sampleAt(s);
      for (const side of [-1, 1] as const) {
        // Layer 1: Dense immediate roadside forest framing the road on both sides
        placeForestTree(samp, side, 1.9 + rand() * 6.5, true);
        if (rand() < 0.82) {
          const sAlt = Math.min(totalLen - 20, s + (rand() - 0.5) * stepM * 0.9);
          placeForestTree(track.sampleAt(sAlt), side, 4.5 + rand() * 9.5, true);
        }

        // Layer 2: Thick inner hillside woods (11m .. 30m from road edge)
        const sInner = Math.min(totalLen - 20, s + (rand() - 0.5) * stepM);
        placeForestTree(track.sampleAt(sInner), side, 11.5 + rand() * 17.5, false);
        if (rand() < 0.82) {
          placeForestTree(samp, side, 18.0 + rand() * 19.0, false);
        }

        // Layer 3: Mid-slope forest canopy (32m .. 64m from road edge)
        placeForestTree(samp, side, 32.0 + rand() * 28.0, false);
        if (rand() < 0.7) {
          const sMid = Math.min(totalLen - 20, s + (rand() - 0.5) * stepM);
          placeForestTree(track.sampleAt(sMid), side, 44.0 + rand() * 24.0, false);
        }

        // Layer 4: Outer ridge & deep valley woods (62m .. 104m) so forest covers everything
        if (rand() < 0.9) {
          const sFar = Math.min(totalLen - 20, s + (rand() - 0.5) * stepM);
          placeForestTree(track.sampleAt(sFar), side, 62.0 + rand() * 40.0, false);
        }
      }
    }

    // Pine trees flanking the mountain ridges outside the start tunnel mouth
    for (let s = TOUGE_CONFIG.tunnelStartS + 20; s <= TOUGE_CONFIG.tunnelEndS + 8; s += 10) {
      const samp = track.sampleAt(s);
      for (const side of [-1, 1] as const) {
        placeForestTree(samp, side, 8.5 + rand() * 28.0, false);
      }
    }

    // Surround the closed 240m Left Y-Spur with dense pine/spruce forest so it terminates in woods
    for (let i = 16; i < track.leftSpurSamples.length; i += 4) {
      const sp = track.leftSpurSamples[i];
      for (const side of [-1, 1] as const) {
        const distOut = 2.5 + rand() * 14.0;
        const absLat = sp.halfWidth + distOut;
        const wx = sp.position.x + sp.right.x * absLat * side;
        const wz = sp.position.z + sp.right.z * absLat * side;
        if (!isClearOfRoads(wx, wz, 1.1)) continue;
        dummy.position.set(wx, sp.position.y - 0.4, wz);
        dummy.scale.setScalar(0.85 + rand() * 0.45);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.updateMatrix();
        const spId = rand() < 0.52 ? 'pine_tree' : 'spruce';
        const t = 0.84 + rand() * 0.25;
        const color = new THREE.Color(t, t, t);
        const targetChunk = getChunkDataForS(TOUGE_CONFIG.yForkS + sp.s);
        if (distOut <= 50) {
          targetChunk.nearMatrices[spId].push(dummy.matrix.clone());
          targetChunk.nearColors[spId].push(color);
        } else {
          targetChunk.farLodMatrices[spId].push(dummy.matrix.clone());
          targetChunk.farLodColors[spId].push(color);
        }
      }
    }

    // Cap closed end of the Left Y-Spur behind dense pine trees
    const endSpur = track.leftSpurSamples[track.leftSpurSamples.length - 1];
    if (endSpur) {
      for (let k = -3; k <= 3; k++) {
        const wx = endSpur.position.x + endSpur.tangent.x * (6 + rand() * 16) + endSpur.right.x * k * 4.2;
        const wz = endSpur.position.z + endSpur.tangent.z * (6 + rand() * 16) + endSpur.right.z * k * 4.2;
        if (!isClearOfRoads(wx, wz, 1.0)) continue;
        dummy.position.set(wx, endSpur.position.y - 0.4, wz);
        dummy.scale.setScalar(0.95 + rand() * 0.4);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.updateMatrix();
        const spId = rand() < 0.5 ? 'pine_tree' : 'spruce';
        const targetChunk = getChunkDataForS(TOUGE_CONFIG.yForkS + 240);
        targetChunk.nearMatrices[spId].push(dummy.matrix.clone());
        targetChunk.nearColors[spId].push(new THREE.Color(0.92, 0.92, 0.92));
      }
    }

    // Generate shared LOD geometries and materials
    const lodGeos: Record<TreeAssetSpec['id'], THREE.BufferGeometry> = {
      pine_tree: createPineLodGeometry(),
      spruce: createSpruceLodGeometry(),
      bamboo_bush: createBambooLodGeometry(),
      birch_tree: createBirchLodGeometry(),
    };
    const lodMats = createLodMaterials();

    for (const spec of TREE_SPECS) {
      this.disposables.push(lodGeos[spec.id], lodMats[spec.id]);
    }
    for (const tree of loadedTrees) {
      for (const part of tree.parts) {
        this.disposables.push(part.geometry, part.material);
      }
    }

    // Emit instanced meshes inside each spatial chunk
    for (const cData of chunkDataList) {
      const chunkGroup = cData.chunk.group;

      // 1. Detailed Near GLTF Tree Meshes (<= 50m from road edge)
      for (const tree of loadedTrees) {
        const matrices = cData.nearMatrices[tree.id];
        const colors = cData.nearColors[tree.id];
        if (!matrices || matrices.length === 0) continue;

        for (const part of tree.parts) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
          inst.castShadow = !isSoftwareGl;
          inst.receiveShadow = true;

          for (let i = 0; i < matrices.length; i++) {
            inst.setMatrixAt(i, matrices[i]);
            inst.setColorAt(i, colors[i]);
          }
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
          chunkGroup.add(inst);
        }
      }

      // 2. Low-Poly LOD Tree Meshes (> 50m from road edge, no alpha cutout, ultra-fast single draw call)
      for (const spec of TREE_SPECS) {
        const matrices = cData.farLodMatrices[spec.id];
        const colors = cData.farLodColors[spec.id];
        if (!matrices || matrices.length === 0) continue;

        const lodGeo = lodGeos[spec.id];
        const lodMat = lodMats[spec.id];
        const inst = new THREE.InstancedMesh(lodGeo, lodMat, matrices.length);
        inst.castShadow = false;
        inst.receiveShadow = true;

        for (let i = 0; i < matrices.length; i++) {
          inst.setMatrixAt(i, matrices[i]);
          inst.setColorAt(i, colors[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        chunkGroup.add(inst);
      }
    }

    // Initialize initial active chunks for player starting position (s = 0)
    this.updateActiveChunks(0);
  }

  private buildApexKerbs(track: TougeTrack) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 64, 128, 64);

    const kerbTex = new THREE.CanvasTexture(c);
    kerbTex.colorSpace = THREE.SRGBColorSpace;
    kerbTex.wrapS = THREE.RepeatWrapping;
    kerbTex.wrapT = THREE.RepeatWrapping;

    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.65,
      metalness: 0.05,
    });
    const kerbGeo = new THREE.BoxGeometry(0.56, 0.04, 2.05);
    const dummy = new THREE.Object3D();

    const spots: { s: TrackSample; side: number }[] = [];
    for (let i = 10; i < track.samples.length - 10; i++) {
      const s = track.samples[i];
      if (s.highwayFactor < 0.25 && Math.abs(s.curvature) > 0.011 && s.s > TOUGE_CONFIG.tunnelEndS + 15) {
        spots.push({ s, side: s.curvature > 0 ? 1 : -1 });
      }
    }
    if (spots.length === 0) {
      kerbTex.dispose();
      kerbMat.dispose();
      kerbGeo.dispose();
      return;
    }

    const kerbInst = new THREE.InstancedMesh(kerbGeo, kerbMat, spots.length);
    kerbInst.receiveShadow = true;
    for (let i = 0; i < spots.length; i++) {
      const { s, side } = spots[i];
      const lat = (s.halfWidth - TOUGE_CONFIG.shoulderWidth - 0.1) * side;
      dummy.position.set(
        s.position.x + s.right.x * lat,
        s.position.y + s.right.y * lat + 0.015,
        s.position.z + s.right.z * lat,
      );
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), -s.bankRad);
      dummy.updateMatrix();
      kerbInst.setMatrixAt(i, dummy.matrix);
    }
    kerbInst.instanceMatrix.needsUpdate = true;
    kerbInst.computeBoundingSphere();
    this.group.add(kerbInst);
    this.disposables.push(kerbTex, kerbMat, kerbGeo);
  }

  private buildHighwayStreetlights(track: TougeTrack) {
    const startS = TOUGE_CONFIG.highwayStartS + 35;
    const endS = TOUGE_CONFIG.yForkS - 25;
    const spacing = 54;
    const positions: { samp: TrackSample; side: -1 | 1 }[] = [];
    let toggle: -1 | 1 = 1;
    for (let s = startS; s <= endS; s += spacing) {
      positions.push({ samp: track.sampleAt(s), side: toggle });
      toggle = toggle === 1 ? -1 : 1;
    }
    if (positions.length === 0) return;

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 7.6, 6);
    const armGeo = new THREE.BoxGeometry(2.8, 0.12, 0.12);
    const lampGeo = new THREE.BoxGeometry(0.9, 0.14, 0.34);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.35 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffdf9a',
      emissive: '#ff9d2e',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.nightEmissives.push(lampMat);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, positions.length);
    const armInst = new THREE.InstancedMesh(armGeo, poleMat, positions.length);
    const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, positions.length);

    // Subtle soft amber glow discs on the 4-lane highway tarmac underneath streetlights at night
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,180,82,0.55)');
    g.addColorStop(0.45, 'rgba(255,150,50,0.18)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const poolTex = new THREE.CanvasTexture(c);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const poolGeo = new THREE.PlaneGeometry(16, 16);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.highwayPoolMats.push(poolMat);

    const dummy = new THREE.Object3D();
    positions.forEach(({ samp, side }, i) => {
      const yaw = Math.atan2(samp.tangent.x, samp.tangent.z);
      const baseLat = (samp.halfWidth + 0.65) * side;
      const bx = samp.position.x + samp.right.x * baseLat;
      const by = samp.position.y + samp.right.y * baseLat;
      const bz = samp.position.z + samp.right.z * baseLat;

      dummy.position.set(bx, by + 3.8, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      const armLat = (samp.halfWidth - 0.75) * side;
      dummy.position.set(
        samp.position.x + samp.right.x * armLat,
        by + 7.55,
        samp.position.z + samp.right.z * armLat,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      const lampLat = (samp.halfWidth - 1.95) * side;
      const lx = samp.position.x + samp.right.x * lampLat;
      const lz = samp.position.z + samp.right.z * lampLat;
      dummy.position.set(lx, by + 7.46, lz);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      lampInst.setMatrixAt(i, dummy.matrix);

      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.position.set(lx, samp.position.y + 0.03, lz);
      this.group.add(pool);
    });

    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    lampInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    lampInst.computeBoundingSphere();
    this.group.add(poleInst, armInst, lampInst);
    this.disposables.push(poleGeo, armGeo, lampGeo, poleMat, lampMat, poolTex, poolGeo, poolMat);
  }

  private buildValleyNightLights(track: TougeTrack) {
    // Distant mountain valley town lights down below the pass, glowing gently at dusk & night
    const count = 320;
    const pos = new Float32Array(count * 3);
    let seed = 818181;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const centerSamp = track.sampleAt(TOUGE_CONFIG.highwayStartS + 600);
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 260 + rand() * 780;
      const clusterJitter = (rand() - 0.5) * 90;
      pos[i * 3] = centerSamp.position.x + Math.cos(ang) * dist + clusterJitter;
      pos[i * 3 + 1] = 28 + rand() * 24;
      pos[i * 3 + 2] = centerSamp.position.z + Math.sin(ang) * dist + clusterJitter;
    }

    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,220,145,1)');
    g.addColorStop(0.35, 'rgba(255,175,85,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffcf86',
      map: tex,
      size: 6.0,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
    this.valleyLightsMat = mat;
    this.disposables.push(tex, geo, mat);
  }

  private setupFxParticles() {
    this.fxPositions = new Float32Array(this.maxParticles * 3);
    this.fxColors = new Float32Array(this.maxParticles * 3);
    this.fxVel = new Float32Array(this.maxParticles * 3);
    this.fxLife = new Float32Array(this.maxParticles);
    this.fxMaxLife = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.fxPositions[i * 3 + 1] = -9999;
      this.fxLife[i] = 0;
      this.fxMaxLife[i] = 1;
    }

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);
    sprite.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.BufferGeometry();
    this.fxPosAttr = new THREE.BufferAttribute(this.fxPositions, 3);
    this.fxColAttr = new THREE.BufferAttribute(this.fxColors, 3);
    geo.setAttribute('position', this.fxPosAttr);
    geo.setAttribute('color', this.fxColAttr);

    const mat = new THREE.PointsMaterial({
      size: 0.72,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.group.add(points);
    this.disposables.push(sprite, geo, mat);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    lifeSec: number,
  ) {
    const idx = this.fxCursor;
    this.fxCursor = (this.fxCursor + 1) % this.maxParticles;

    this.fxPositions[idx * 3] = x;
    this.fxPositions[idx * 3 + 1] = y;
    this.fxPositions[idx * 3 + 2] = z;

    this.fxVel[idx * 3] = vx;
    this.fxVel[idx * 3 + 1] = vy;
    this.fxVel[idx * 3 + 2] = vz;

    this.fxColors[idx * 3] = r;
    this.fxColors[idx * 3 + 1] = g;
    this.fxColors[idx * 3 + 2] = b;

    this.fxLife[idx] = lifeSec;
    this.fxMaxLife[idx] = lifeSec;
  }

  public updateEffects(tel: F40Telemetry, dt: number, nightFactor: number) {
    const fx = Math.sin(tel.headingRad);
    const fz = Math.cos(tel.headingRad);
    const rx = -Math.cos(tel.headingRad);
    const rz = Math.sin(tel.headingRad);

    // Emit rear tire slip smoke or heavy brake lockup dust
    const tireSlip = Math.max(0, tel.slipRatio - 0.28);
    const lockup = tel.brake > 0.85 && tel.speedKmh > 45 ? 0.35 : 0;
    const smokeIntensity = Math.min(1, tireSlip * 1.4 + lockup);

    if (smokeIntensity > 0.08 && tel.speedKmh > 22) {
      this.fxEmitAccum += dt * (18 + smokeIntensity * 42);
      const col = 0.62 - nightFactor * 0.25;
      while (this.fxEmitAccum >= 1) {
        this.fxEmitAccum -= 1;
        for (const side of [-0.82, 0.82]) {
          const px = tel.position.x - fx * 1.32 + rx * side + (Math.random() - 0.5) * 0.14;
          const py = tel.position.y + 0.14;
          const pz = tel.position.z - fz * 1.32 + rz * side + (Math.random() - 0.5) * 0.14;
          this.spawnParticle(
            px,
            py,
            pz,
            -fx * 1.6 + (Math.random() - 0.5) * 1.4,
            0.65 + Math.random() * 0.8,
            -fz * 1.6 + (Math.random() - 0.5) * 1.4,
            col,
            col,
            col * 1.03,
            0.48 + Math.random() * 0.28,
          );
        }
      }
    }

    // Emit Armco barrier collision sparks from the side touching the guardrail
    if (tel.guardrailImpactPulse > 0.15 && tel.speedKmh > 12) {
      const wallSign = tel.lateralOffset >= 0 ? 1 : -1;
      const sparkCount = Math.min(6, Math.ceil(tel.guardrailImpactPulse * 6));
      for (let i = 0; i < sparkCount; i++) {
        const px = tel.position.x + rx * (wallSign * 0.98) + fx * ((Math.random() - 0.5) * 1.6);
        const py = tel.position.y + 0.42 + Math.random() * 0.28;
        const pz = tel.position.z + rz * (wallSign * 0.98) + fz * ((Math.random() - 0.5) * 1.6);
        this.spawnParticle(
          px,
          py,
          pz,
          -rx * wallSign * (3.0 + Math.random() * 5.0) - fx * 3.5,
          2.0 + Math.random() * 4.0,
          -rz * wallSign * (3.0 + Math.random() * 5.0) - fz * 3.5,
          1.0,
          0.7 + Math.random() * 0.3,
          0.15,
          0.25 + Math.random() * 0.2,
        );
      }
    }

    // Integrate active particles with zero allocations
    let anyActive = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const life = this.fxLife[i];
      if (life <= 0) continue;
      anyActive = true;
      const nextLife = life - dt;
      this.fxLife[i] = nextLife;
      if (nextLife <= 0) {
        this.fxPositions[i * 3 + 1] = -9999;
        continue;
      }
      this.fxPositions[i * 3] += this.fxVel[i * 3] * dt;
      this.fxPositions[i * 3 + 1] += this.fxVel[i * 3 + 1] * dt;
      this.fxPositions[i * 3 + 2] += this.fxVel[i * 3 + 2] * dt;
      this.fxVel[i * 3] *= 0.96;
      this.fxVel[i * 3 + 1] = Math.max(-2.5, this.fxVel[i * 3 + 1] - dt * 1.1);
      this.fxVel[i * 3 + 2] *= 0.96;

      const fade = Math.max(0, nextLife / this.fxMaxLife[i]);
      this.fxColors[i * 3] *= 0.97 + fade * 0.03;
      this.fxColors[i * 3 + 1] *= 0.97 + fade * 0.03;
      this.fxColors[i * 3 + 2] *= 0.97 + fade * 0.03;
    }

    if (anyActive || smokeIntensity > 0.08 || tel.guardrailImpactPulse > 0.22) {
      this.fxPosAttr.needsUpdate = true;
      this.fxColAttr.needsUpdate = true;
    }
  }

  public setNightIntensity(nightFactor: number) {
    const boost = 0.25 + nightFactor * 2.4;
    for (const mat of this.nightEmissives) {
      mat.emissiveIntensity = boost;
    }
    const poolOpacity = THREE.MathUtils.smoothstep(nightFactor, 0.22, 0.85) * 0.34;
    for (const pm of this.highwayPoolMats) {
      pm.opacity = poolOpacity;
    }
    if (this.valleyLightsMat) {
      this.valleyLightsMat.opacity = THREE.MathUtils.smoothstep(nightFactor, 0.25, 0.82) * 0.85;
    }
  }

  public dispose() {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
