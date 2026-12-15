import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { F40_SPECS as SPECS } from '../sim/f40Specs';
import type { F40Telemetry as Telemetry } from '../sim/f40Physics';

interface WheelPivot {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 256, 28, 128, 256, 126);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.48)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  return new THREE.CanvasTexture(c);
}

function createSoftHaloSpriteTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.28, midRgba);
  g.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Computes left (x < 0) and right (x > 0) geometric centers of a symmetrical car mesh
 * in chassisGroup local coordinates after alignment.
 */
function computeLeftRightMeshCenters(
  mesh: THREE.Mesh,
  chassisGroup: THREE.Group,
): { left: THREE.Vector3; right: THREE.Vector3 } | null {
  const pos = mesh.geometry?.attributes?.position;
  if (!pos) return null;
  mesh.updateWorldMatrix(true, false);
  const worldMat = mesh.matrixWorld;
  const invChassis = new THREE.Matrix4().copy(chassisGroup.matrixWorld).invert();
  const toLocal = new THREE.Matrix4().multiplyMatrices(invChassis, worldMat);

  const lMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const rMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const rMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const v = new THREE.Vector3();
  let hasL = false;
  let hasR = false;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(toLocal);
    if (v.x < -0.15) {
      lMin.min(v);
      lMax.max(v);
      hasL = true;
    } else if (v.x > 0.15) {
      rMin.min(v);
      rMax.max(v);
      hasR = true;
    }
  }

  if (!hasL || !hasR) return null;
  return {
    left: lMin.add(lMax).multiplyScalar(0.5),
    right: rMin.add(rMax).multiplyScalar(0.5),
  };
}

export class F40CarRig {
  public readonly root = new THREE.Group();
  public readonly chassisGroup = new THREE.Group();
  public readonly cockpitAnchor = new THREE.Vector3(0.312, 0.805, -0.103);

  private wheelPivots: WheelPivot[] = [];
  private taillightMats: THREE.MeshStandardMaterial[] = [];
  private taillightGlassMats: THREE.MeshStandardMaterial[] = [];
  private headlightBulbMats: THREE.MeshStandardMaterial[] = [];
  private headlightLensMats: THREE.MeshPhysicalMaterial[] = [];
  private brakeDiscMats: THREE.MeshStandardMaterial[] = [];
  private cockpitDialMat: THREE.MeshStandardMaterial | null = null;

  // Live canvas renderer for the built-in 3D Veglia Borletti instrument cluster (tex_6)
  private dialCanvas: HTMLCanvasElement | null = null;
  private dialCtx: CanvasRenderingContext2D | null = null;
  private dialBaseImage: CanvasImageSource | null = null;
  private dialTexture: THREE.CanvasTexture | null = null;
  private lastDialDrawSec = -1;

  // Realistic soft 1987 warm-halogen yellow headlights + rear crimson spill
  private headlightSpotL!: THREE.SpotLight;
  private headlightSpotR!: THREE.SpotLight;
  private headlightBounceLight!: THREE.PointLight;
  private rearTailPointLight!: THREE.PointLight;
  private headlightHalos: THREE.Sprite[] = [];
  private rearHalos: THREE.Sprite[] = [];
  private headlightBeams: THREE.Mesh[] = [];
  private headlightBeamMats: THREE.MeshBasicMaterial[] = [];

  private contactShadowMesh!: THREE.Mesh;
  private isCockpitHiddenBody = false;
  private windshieldMeshes: THREE.Mesh[] = [];

  // Reusable scratchpad vectors for road plane alignment
  private readonly _tmpHForward = new THREE.Vector3();
  private readonly _tmpCarFwd = new THREE.Vector3();
  private readonly _tmpCarLeft = new THREE.Vector3();
  private readonly _tmpCarUp = new THREE.Vector3();
  private readonly _rotMatrix = new THREE.Matrix4();

  constructor() {
    this.root.add(this.chassisGroup);

    // Ground contact shadow plane sitting just above road Y=0
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.65, 5.15);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadowMesh.position.y = 0.018;
    this.root.add(this.contactShadowMesh);

    // Dual F40 vintage warm tungsten-halogen (~3200K) yellow headlights (+Z forward)
    const makeSpot = (xOffset: number) => {
      const spot = new THREE.SpotLight(
        '#ffd980',
        0,
        205,
        THREE.MathUtils.degToRad(44),
        0.9,
        1.18,
      );
      spot.position.set(xOffset, 0.52, 2.02);
      spot.target.position.set(xOffset * 0.45, -0.35, 42);
      spot.castShadow = false;
      this.chassisGroup.add(spot);
      this.chassisGroup.add(spot.target);
      return spot;
    };
    this.headlightSpotL = makeSpot(-0.62);
    this.headlightSpotR = makeSpot(0.62);

    // Soft near-field warm halogen pool just ahead of the nose for smooth close-road transition
    this.headlightBounceLight = new THREE.PointLight('#ffd678', 0, 28, 1.45);
    this.headlightBounceLight.position.set(0, 0.65, 3.6);
    this.chassisGroup.add(this.headlightBounceLight);

    // Soft rear red taillight spill illuminating tarmac & rear diffuser
    this.rearTailPointLight = new THREE.PointLight('#ff1e10', 0, 8.5, 1.85);
    this.rearTailPointLight.position.set(0, 0.68, -2.35);
    this.chassisGroup.add(this.rearTailPointLight);
  }

  public async load(
    isSoftwareGl: boolean,
    onProgress: (ratio: number) => void,
  ): Promise<void> {
    const loader = new GLTFLoader();
    const metaRes = await fetch('/api/assets/f40/meta', { credentials: 'same-origin' });
    if (!metaRes.ok) {
      throw new Error(`Failed to fetch F40 metadata: ${metaRes.status}`);
    }
    const { size: totalBytes, chunkSize } = (await metaRes.json()) as {
      size: number;
      chunkSize: number;
    };
    const buffer = new Uint8Array(totalBytes);
    let offset = 0;

    while (offset < totalBytes) {
      const end = Math.min(totalBytes - 1, offset + chunkSize - 1);
      const chunkRes = await fetch(`/api/assets/f40/chunk?start=${offset}&end=${end}`, {
        credentials: 'same-origin',
      });
      if (!chunkRes.ok) {
        throw new Error(`Failed to fetch F40 chunk (${offset}-${end}): ${chunkRes.status}`);
      }
      const chunkBuf = new Uint8Array(await chunkRes.arrayBuffer());
      buffer.set(chunkBuf, offset);
      offset += chunkBuf.byteLength;
      onProgress(Math.min(1, offset / totalBytes));
    }

    const gltf = await loader.parseAsync(buffer.buffer, '/api/assets/');

    const model = gltf.scene;
    model.updateMatrixWorld(true);

    // Measure raw world bounds & locate RearLight to guarantee +Z forward alignment
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const longestHoriz = Math.max(size.x, size.z, 0.001);
    const scaleFactor = SPECS.lengthM / longestHoriz;

    const alignWrapper = new THREE.Group();
    alignWrapper.add(model);

    model.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);
    model.scale.setScalar(scaleFactor);
    alignWrapper.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(alignWrapper);
    const scaledSize = new THREE.Vector3();
    scaledBox.getSize(scaledSize);
    if (scaledSize.x > scaledSize.z * 1.15) {
      alignWrapper.rotation.y = Math.PI / 2;
      alignWrapper.updateMatrixWorld(true);
    }

    const rearObj = model.getObjectByName('RearLight_7_17_61') ?? model.getObjectByName('RedGlass_15_37_64');
    if (rearObj) {
      const rBox = new THREE.Box3().setFromObject(rearObj);
      const rCenter = new THREE.Vector3();
      rBox.getCenter(rCenter);
      if (rCenter.z > 0) {
        alignWrapper.rotation.y += Math.PI;
        alignWrapper.updateMatrixWorld(true);
      }
    }

    const finalBox = new THREE.Box3().setFromObject(alignWrapper);
    const finalCenter = new THREE.Vector3();
    finalBox.getCenter(finalCenter);
    alignWrapper.position.x -= finalCenter.x;
    alignWrapper.position.y -= finalBox.min.y;
    alignWrapper.position.z -= finalCenter.z;
    alignWrapper.updateMatrixWorld(true);

    // Measure cockpitAnchor, light positions, and wheel hubs BEFORE attaching alignWrapper to moving root/chassisGroup
    const dialsObj = model.getObjectByName('Dials_0_3_22');
    if (dialsObj) {
      const dBox = new THREE.Box3().setFromObject(dialsObj);
      const dCenter = new THREE.Vector3();
      dBox.getCenter(dCenter);
      // Driver eye sits directly behind the steering wheel, clear of headrest/roof, looking over Veglia dials & hood
      this.cockpitAnchor.set(dCenter.x, Math.max(0.805, dCenter.y + 0.178), dCenter.z - 0.73);
      dialsObj.visible = false;
    }

    // Snap headlights & halos to the exact 3D front/rear lamp coordinates of the aligned GLB
    this.bindExactLightPositions(model, alignWrapper);

    // Upgrade PBR materials + build live Veglia Borletti instrument canvas
    model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const upgraded = mats.map((rawMat) => {
        if (!rawMat) return rawMat;
        const mName = (rawMat.name || '').toLowerCase();
        const mat = rawMat as THREE.MeshStandardMaterial;

        if (mName === 'paint') {
          return new THREE.MeshPhysicalMaterial({
            color: mat.color ? mat.color.clone().multiplyScalar(0.96) : new THREE.Color('#c41212'),
            map: mat.map,
            normalMap: mat.normalMap,
            roughness: 0.22,
            metalness: 0.04,
            clearcoat: 0.78,
            clearcoatRoughness: 0.09,
            envMapIntensity: 0.45,
            side: mat.side ?? THREE.DoubleSide,
          });
        }

        if (mName === 'carbon') {
          return new THREE.MeshPhysicalMaterial({
            color: mat.color ? mat.color.clone() : new THREE.Color('#141519'),
            map: mat.map,
            normalMap: mat.normalMap,
            roughness: 0.34,
            metalness: 0.25,
            clearcoat: 0.45,
            clearcoatRoughness: 0.16,
            envMapIntensity: 0.52,
            side: mat.side ?? THREE.DoubleSide,
          });
        }

        if (mName === 'll_shell') {
          // Outer clear glass housing over front F40 headlight buckets
          const lens = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#fff1cc'),
            emissive: new THREE.Color('#ffd373'),
            emissiveIntensity: 0.15,
            transparent: true,
            opacity: 0.34,
            roughness: 0.06,
            metalness: 0.02,
            clearcoat: 0.85,
            envMapIntensity: 0.6,
            depthWrite: false,
          });
          this.headlightLensMats.push(lens);
          return lens;
        }

        if (mName.includes('glass') && mName !== 'rearlightsglass') {
          this.windshieldMeshes.push(mesh);
          return new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#9ab4c7'),
            transparent: true,
            opacity: mName.includes('front') ? 0.1 : 0.22,
            roughness: 0.06,
            metalness: 0.04,
            clearcoat: 0.45,
            envMapIntensity: 0.4,
            depthWrite: false,
          });
        }

        if (mName === 'windows') {
          this.windshieldMeshes.push(mesh);
          return new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#9ab4c7'),
            transparent: true,
            opacity: 0.18,
            roughness: 0.06,
            metalness: 0.04,
            clearcoat: 0.45,
            envMapIntensity: 0.4,
            depthWrite: false,
          });
        }

        if (mName === 'rearlights') {
          const cloned = mat.clone();
          cloned.emissive = new THREE.Color('#ff1c0d');
          cloned.emissiveMap = mat.emissiveMap ?? mat.map;
          cloned.emissiveIntensity = 0.65;
          cloned.toneMapped = false;
          this.taillightMats.push(cloned);
          return cloned;
        }

        if (mName === 'rearlightsglass') {
          const cloned = mat.clone();
          cloned.color = new THREE.Color('#6b0808');
          cloned.emissive = new THREE.Color('#ff1508');
          cloned.emissiveIntensity = 0.18;
          cloned.roughness = 0.08;
          cloned.opacity = 0.38;
          cloned.transparent = true;
          this.taillightGlassMats.push(cloned);
          return cloned;
        }

        if (mName === 'headlight' || mName === 'hl_inside') {
          const cloned = mat.clone();
          cloned.color = new THREE.Color('#ffe8ad');
          cloned.emissive = new THREE.Color('#ffd36e');
          cloned.emissiveIntensity = 0.45;
          cloned.toneMapped = false;
          this.headlightBulbMats.push(cloned);
          return cloned;
        }

        if (mName.includes('brakedisc')) {
          const cloned = mat.clone();
          cloned.emissive = new THREE.Color('#ff3d00');
          cloned.emissiveIntensity = 0;
          this.brakeDiscMats.push(cloned);
          return cloned;
        }

        if (mName === 'cockpit' && mat.map?.image) {
          return this.createLiveCockpitGaugeMaterial(mat);
        }

        return mat;
      });

      mesh.material = Array.isArray(mesh.material) ? upgraded : upgraded[0];
    });

    // Bind wheel & rim rotation pivots accurately in chassis-local space, then attach finished car to chassisGroup
    this.setupWheelPivots(model, alignWrapper);
    this.chassisGroup.add(alignWrapper);
    this.root.updateMatrixWorld(true);
  }

  private createLiveCockpitGaugeMaterial(origMat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const srcImg = origMat.map!.image as HTMLImageElement | HTMLCanvasElement;
    const w = (srcImg as { width?: number }).width || 1024;
    const h = (srcImg as { height?: number }).height || 512;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(srcImg, 0, 0, w, h);

    const liveTex = new THREE.CanvasTexture(canvas);
    liveTex.colorSpace = THREE.SRGBColorSpace;
    liveTex.flipY = origMat.map!.flipY;
    liveTex.wrapS = origMat.map!.wrapS;
    liveTex.wrapT = origMat.map!.wrapT;
    liveTex.anisotropy = 8;

    this.dialCanvas = canvas;
    this.dialCtx = ctx;
    this.dialBaseImage = srcImg;
    this.dialTexture = liveTex;

    const mat = origMat.clone();
    mat.map = liveTex;
    mat.emissiveMap = liveTex;
    mat.emissive = new THREE.Color('#ffd096');
    mat.emissiveIntensity = 0.55;
    mat.roughness = 0.45;
    this.cockpitDialMat = mat;

    this.redrawCockpitDials(0, SPECS.idleRpm, -0.45);
    return mat;
  }

  private drawVegliaNeedle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    angleDeg: number,
    length: number,
    tail: number,
    baseHalfW: number,
  ) {
    const rad = (angleDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);

    // Subtle needle shadow for 3D depth on the cluster face
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.moveTo(-tail, baseHalfW + 1.5);
    ctx.lineTo(length, 1.5);
    ctx.lineTo(-tail, -baseHalfW + 1.5);
    ctx.closePath();
    ctx.fill();

    // Authentic bright Veglia Borletti orange-red needle
    ctx.fillStyle = '#ff3b14';
    ctx.beginPath();
    ctx.moveTo(-tail, baseHalfW);
    ctx.lineTo(length, 0);
    ctx.lineTo(-tail, -baseHalfW);
    ctx.closePath();
    ctx.fill();

    // Matte black center pivot cap
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(5.5, baseHalfW * 2.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  private redrawCockpitDials(
    speedKmh: number,
    rpm: number,
    boostBar: number,
    oilPressureBar = 4.2,
    waterTempC = 86,
    oilTempC = 92,
    fuelRatio = 0.85,
  ) {
    if (!this.dialCtx || !this.dialCanvas || !this.dialBaseImage || !this.dialTexture) return;
    const ctx = this.dialCtx;
    const w = this.dialCanvas.width;
    const h = this.dialCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.dialBaseImage, 0, 0, w, h);

    // Scale coordinates automatically based on texture dimensions (1024x512)
    const sx = w / 1024;
    const sy = h / 512;

    // 1. Large Speedometer (0..360 km/h) -> Counter-clockwise -148.2 deg to -35.0 deg (247 deg sweep)
    const clampedSpeed = Math.max(0, Math.min(360, speedKmh));
    const speedDeg = -148.2 - (clampedSpeed / 360) * 247.0;
    this.drawVegliaNeedle(ctx, 158.8 * sx, 392.8 * sy, speedDeg, 88 * sx, 16 * sx, 3.2 * sx);

    // 2. Large Tachometer (0..8,000 RPM) -> Counter-clockwise -158.0 deg to -398.0 deg (240 deg sweep)
    const clampedRpm = Math.max(0, Math.min(8000, rpm));
    const rpmDeg = -158.0 - (clampedRpm / 8000) * 240.0;
    this.drawVegliaNeedle(ctx, 454.9 * sx, 400.6 * sy, rpmDeg, 90 * sx, 16 * sx, 3.2 * sx);

    // 3. Twin-Turbo Boost Gauge (-0.6..+1.5 bar) -> Clockwise across top arc -174.7 deg to -35.0 deg
    const normBoost = THREE.MathUtils.clamp((boostBar + 0.6) / 2.1, 0, 1);
    const boostDeg = -174.7 + normBoost * 139.7;
    this.drawVegliaNeedle(ctx, 689.0 * sx, 216.2 * sy, boostDeg, 30 * sx, 6 * sx, 1.8 * sx);

    // 4. Oil Pressure Gauge (0..10 bar) -> Clockwise across top arc -165 deg to -15 deg
    const normOilP = THREE.MathUtils.clamp(oilPressureBar / 10, 0, 1);
    const oilPDeg = -165.0 + normOilP * 150.0;
    this.drawVegliaNeedle(ctx, 195.0 * sx, 124.3 * sy, oilPDeg, 30 * sx, 6 * sx, 1.8 * sx);

    // 5. Water / Coolant Temperature Gauge (60..140 °C) -> Clockwise across top arc -160 deg to -20 deg
    const normWaterT = THREE.MathUtils.clamp((waterTempC - 60) / 80, 0, 1);
    const waterTDeg = -160.0 + normWaterT * 140.0;
    this.drawVegliaNeedle(ctx, 65.8 * sx, 118.8 * sy, waterTDeg, 30 * sx, 6 * sx, 1.8 * sx);

    // 6. Oil Temperature Gauge (60..120 °C) -> Clockwise across top arc -165 deg to -15 deg
    const normOilT = THREE.MathUtils.clamp((oilTempC - 60) / 60, 0, 1);
    const oilTDeg = -165.0 + normOilT * 150.0;
    this.drawVegliaNeedle(ctx, 673.8 * sx, 295.0 * sy, oilTDeg, 24 * sx, 5 * sx, 1.6 * sx);

    // 7. Fuel Level Gauge (Empty to Full) -> Clockwise across top arc -165 deg to -15 deg
    const fuelDeg = -165.0 + THREE.MathUtils.clamp(fuelRatio, 0, 1) * 150.0;
    this.drawVegliaNeedle(ctx, 308.1 * sx, 120.3 * sy, fuelDeg, 24 * sx, 5 * sx, 1.6 * sx);

    this.dialTexture.needsUpdate = true;
  }

  private bindExactLightPositions(model: THREE.Object3D, chassisLocalRoot: THREE.Group) {
    const headMesh = (model.getObjectByName('Object_68') ?? model.getObjectByName('Object_72')) as THREE.Mesh | undefined;
    const frontHaloTex = createSoftHaloSpriteTexture('rgba(255,244,205,0.92)', 'rgba(255,208,110,0.42)');
    const rearHaloTex = createSoftHaloSpriteTexture('rgba(255,65,40,0.85)', 'rgba(255,16,8,0.34)');

    if (headMesh?.isMesh) {
      const centers = computeLeftRightMeshCenters(headMesh, chassisLocalRoot);
      if (centers) {
        const lPos = centers.left;
        const rPos = centers.right;

        // Place dual SpotLights cleanly just ahead of each headlamp glass (+0.08m Z) aimed down onto the road
        this.headlightSpotL.position.set(lPos.x, lPos.y, lPos.z + 0.08);
        this.headlightSpotL.target.position.set(lPos.x * 0.4, -0.35, lPos.z + 40);

        this.headlightSpotR.position.set(rPos.x, rPos.y, rPos.z + 0.08);
        this.headlightSpotR.target.position.set(rPos.x * 0.4, -0.35, rPos.z + 40);

        this.headlightBounceLight.position.set(0, (lPos.y + rPos.y) * 0.5 + 0.12, Math.max(lPos.z, rPos.z) + 1.85);

        // Soft warm-yellow bulb halos mounted directly on the left & right headlamps
        for (const p of [lPos, rPos]) {
          const spMat = new THREE.SpriteMaterial({
            map: frontHaloTex,
            color: '#ffd982',
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const sp = new THREE.Sprite(spMat);
          sp.position.set(p.x, p.y, p.z + 0.05);
          sp.scale.set(0.58, 0.42, 1);
          chassisLocalRoot.add(sp);
          this.headlightHalos.push(sp);

          // Ultra-subtle warm halogen beam haze cone visible strictly in night fog
          const beamGeo = new THREE.ConeGeometry(2.1, 14.0, 14, 1, true);
          beamGeo.translate(0, -7.0, 0);
          beamGeo.rotateX(-Math.PI / 2);
          const beamMat = new THREE.MeshBasicMaterial({
            color: '#ffd985',
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.set(p.x, p.y - 0.02, p.z + 0.14);
          beam.rotation.x = 0.03;
          chassisLocalRoot.add(beam);
          this.headlightBeams.push(beam);
          this.headlightBeamMats.push(beamMat);
        }
      }
    }

    const rearMesh = model.getObjectByName('Object_96') as THREE.Mesh | undefined;
    if (rearMesh?.isMesh) {
      const rCenters = computeLeftRightMeshCenters(rearMesh, chassisLocalRoot);
      if (rCenters) {
        const lRear = rCenters.left;
        const rRear = rCenters.right;
        this.rearTailPointLight.position.set(0, (lRear.y + rRear.y) * 0.5, Math.min(lRear.z, rRear.z) - 0.35);

        // Pair of outer/inner crimson taillight halos per side matching iconic twin-round F40 tail lamps
        for (const base of [lRear, rRear]) {
          const sign = Math.sign(base.x);
          for (const dx of [-0.095 * sign, 0.095 * sign]) {
            const spMat = new THREE.SpriteMaterial({
              map: rearHaloTex,
              color: '#ff2012',
              transparent: true,
              opacity: 0,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            });
            const sp = new THREE.Sprite(spMat);
            sp.position.set(base.x + dx, base.y, base.z - 0.04);
            sp.scale.set(0.32, 0.32, 1);
            chassisLocalRoot.add(sp);
            this.rearHalos.push(sp);
          }
        }
      }
    }
  }

  private setupWheelPivots(model: THREE.Object3D, chassisLocalRoot: THREE.Group) {
    // GLTFLoader strips dots via PropertyBinding.sanitizeNodeName (e.g. Tire.001 -> Tire001)
    const wheelGroups: THREE.Object3D[] = [];
    model.traverse((obj) => {
      if (/^Tire\.?00[1-4]_/i.test(obj.name)) {
        wheelGroups.push(obj);
      }
    });

    chassisLocalRoot.updateMatrixWorld(true);

    for (const wheelGroup of wheelGroups) {
      const tireBox = new THREE.Box3();
      const rotatingMeshes: THREE.Mesh[] = [];
      const caliperMeshes: THREE.Mesh[] = [];

      wheelGroup.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        const mName = (Array.isArray(m.material) ? m.material[0]?.name : m.material?.name) || '';
        if (/^(brake|brembo)$/i.test(mName)) {
          caliperMeshes.push(m);
        } else {
          rotatingMeshes.push(m);
          tireBox.expandByObject(m);
        }
      });

      if (tireBox.isEmpty() || rotatingMeshes.length === 0) continue;

      const worldCenter = new THREE.Vector3();
      tireBox.getCenter(worldCenter);

      const localCenter = chassisLocalRoot.worldToLocal(worldCenter.clone());
      const isFront = localCenter.z > 0;

      const steerPivot = new THREE.Group();
      steerPivot.position.copy(localCenter);
      const spinPivot = new THREE.Group();
      steerPivot.add(spinPivot);
      chassisLocalRoot.add(steerPivot);

      steerPivot.updateMatrixWorld(true);
      spinPivot.updateMatrixWorld(true);

      for (const m of rotatingMeshes) {
        spinPivot.attach(m);
      }
      if (isFront) {
        for (const cm of caliperMeshes) {
          steerPivot.attach(cm);
        }
      }

      this.wheelPivots.push({ steerPivot, spinPivot, isFront });
    }
  }

  public update(telemetry: Telemetry, nightFactor: number, isCockpitView: boolean, elapsedWallSec = 0) {
    // 1. Place car root on track & align with road normal + heading
    this.root.position.copy(telemetry.position);

    // Align car root with the banked 3D road surface plane using a right-handed basis (det = +1):
    // In Three.js right-handed coordinates (+X = carLeft, +Y = carUp, +Z = carFwd).
    const hx = Math.sin(telemetry.headingRad);
    const hz = Math.cos(telemetry.headingRad);
    const hFwd = this._tmpHForward.set(hx, 0, hz);
    const roadUp = telemetry.roadUp;

    const carFwd = this._tmpCarFwd.copy(hFwd).addScaledVector(roadUp, -hFwd.dot(roadUp)).normalize();
    const carLeft = this._tmpCarLeft.crossVectors(roadUp, carFwd).normalize();
    const carUp = this._tmpCarUp.crossVectors(carFwd, carLeft).normalize();

    this._rotMatrix.makeBasis(carLeft, carUp, carFwd);
    this.root.quaternion.setFromRotationMatrix(this._rotMatrix);

    // Chassis dynamic suspension pitch (dive/squat) and outward body roll relative to the road plane
    this.chassisGroup.rotation.set(telemetry.pitchRad, 0, -telemetry.rollRad, 'XYZ');
    this.contactShadowMesh.rotation.set(0, 0, 0);

    // 2. Spin & steer all 4 wheels around true hub pivots
    for (const wp of this.wheelPivots) {
      if (wp.isFront) {
        wp.steerPivot.rotation.y = -telemetry.steerAngleRad;
      }
      wp.spinPivot.rotation.x = telemetry.wheelSpinRad;
    }

    // 3. Soft realistic vintage yellow headlights, glowing bulbs/lenses & deep red taillights
    // Gently turn headlights on starting around late afternoon/evening (nightFactor > 0.08) and full at night
    const headStrength = THREE.MathUtils.smoothstep(nightFactor, 0.08, 0.65);

    // Physical SpotLight + soft near-field warm halogen fill onto tarmac
    this.headlightSpotL.intensity = headStrength * 260;
    this.headlightSpotR.intensity = headStrength * 260;
    this.headlightBounceLight.intensity = headStrength * 26;

    for (const hm of this.headlightBulbMats) {
      hm.emissiveIntensity = 0.45 + headStrength * 4.8;
    }
    for (const hl of this.headlightLensMats) {
      hl.emissiveIntensity = 0.12 + headStrength * 1.45;
    }
    for (const sp of this.headlightHalos) {
      sp.material.opacity = headStrength * (isCockpitView ? 0.0 : 0.48);
    }
    for (const bm of this.headlightBeamMats) {
      bm.opacity = headStrength * (isCockpitView ? 0.012 : 0.038);
    }

    // Taillights & brake flare
    const tailBase = 0.55 + headStrength * 2.1;
    const brakeFlare = telemetry.brake * 4.6;
    for (const tm of this.taillightMats) {
      tm.emissiveIntensity = tailBase + brakeFlare;
    }
    for (const tg of this.taillightGlassMats) {
      tg.emissiveIntensity = 0.15 + headStrength * 0.45 + telemetry.brake * 1.15;
    }
    for (const sp of this.rearHalos) {
      sp.material.opacity = isCockpitView
        ? 0
        : THREE.MathUtils.clamp(headStrength * 0.34 + telemetry.brake * 0.48, 0, 0.72);
    }
    this.rearTailPointLight.intensity = headStrength * 4.5 + telemetry.brake * 8.5;

    for (const bm of this.brakeDiscMats) {
      bm.emissiveIntensity = telemetry.brakeTemp * 3.8;
    }

    // 4. Live built-in 3D Veglia Borletti gauges + warm vintage amber cluster backlighting
    if (this.cockpitDialMat) {
      this.cockpitDialMat.emissiveIntensity = 0.48 + headStrength * 1.25;
      if (isCockpitView || elapsedWallSec - this.lastDialDrawSec > 0.08) {
        this.lastDialDrawSec = elapsedWallSec;
        this.redrawCockpitDials(
          telemetry.speedKmh,
          telemetry.rpm,
          telemetry.boostBar,
          telemetry.oilPressureBar,
          telemetry.waterTempC,
          telemetry.oilTempC,
          telemetry.fuelRatio,
        );
      }
    }

    // Keep front windshield crisp and unobscured in 1st-person cockpit view
    if (isCockpitView !== this.isCockpitHiddenBody) {
      this.isCockpitHiddenBody = isCockpitView;
      for (const wm of this.windshieldMeshes) {
        const mat = wm.material as THREE.MeshPhysicalMaterial;
        if (mat && mat.transparent) {
          mat.opacity = isCockpitView ? 0.05 : 0.22;
        }
      }
    }
    // Synchronize world matrices immediately so cockpit localToWorld queries use this exact frame
    this.root.updateMatrixWorld(true);
  }

  public getCockpitWorldTransform(
    outPos: THREE.Vector3,
    outLookAt: THREE.Vector3,
    outUp: THREE.Vector3,
    telemetry: Telemetry,
  ) {
    // Driver eye positioned inside LHD F40 cabin so steering wheel, live Veglia dials & road sit cleanly in frame
    const swayX = -telemetry.lateralG * 0.022;
    const swayY = -telemetry.longitudinalG * 0.01;
    const localEye = outPos.set(
      this.cockpitAnchor.x + swayX,
      this.cockpitAnchor.y + swayY,
      this.cockpitAnchor.z,
    );
    this.chassisGroup.localToWorld(localEye);

    const apexLookOffset = -telemetry.steerAngleRad * 1.15 - THREE.MathUtils.clamp(telemetry.lateralG * 0.22, -0.4, 0.4);
    const localTarget = outLookAt.set(
      this.cockpitAnchor.x + apexLookOffset,
      this.cockpitAnchor.y - 0.21 - telemetry.longitudinalG * 0.05,
      this.cockpitAnchor.z + 16,
    );
    this.chassisGroup.localToWorld(localTarget);

    outUp.set(0, 1, 0).transformDirection(this.chassisGroup.matrixWorld).normalize();
  }
}
