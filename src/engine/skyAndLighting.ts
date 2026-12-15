import * as THREE from 'three';

export interface SolarPhaseInfo {
  normalizedTime: number; // 0..1 continuous loop
  label: string;
  nightFactor: number; // 0 = full bright day/noon, 1 = deep night
  sunElevationDeg: number;
}

interface TimeKeyframe {
  t: number;
  label: string;
  sunElevDeg: number;
  sunAzimuthDeg: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  sunGlow: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  sunLight: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  starOpacity: number;
  nightFactor: number;
}

// Dense 11-phase astronomical progression across a full 20-minute cycle:
// Day -> Afternoon -> Evening -> Golden Hour -> Sunset -> Dusk -> Night -> Pre-Dawn -> Sunrise -> Morning -> Noon -> Day
const KEYFRAMES: TimeKeyframe[] = [
  {
    t: 0.0,
    label: 'Day',
    sunElevDeg: 44,
    sunAzimuthDeg: 130,
    zenith: new THREE.Color('#1958ad'),
    horizon: new THREE.Color('#92c7f2'),
    sunGlow: new THREE.Color('#fff5d9'),
    fog: new THREE.Color('#86b8e3'),
    fogDensity: 0.00052,
    sunLight: new THREE.Color('#fff8eb'),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color('#84bef5'),
    hemiGround: new THREE.Color('#1f2a1e'),
    hemiIntensity: 0.8,
    exposure: 0.94,
    starOpacity: 0.0,
    nightFactor: 0.0,
  },
  {
    t: 0.11,
    label: 'Afternoon',
    sunElevDeg: 28,
    sunAzimuthDeg: 158,
    zenith: new THREE.Color('#1b4f9e'),
    horizon: new THREE.Color('#b6cfe8'),
    sunGlow: new THREE.Color('#ffe4b3'),
    fog: new THREE.Color('#9ab6d4'),
    fogDensity: 0.00058,
    sunLight: new THREE.Color('#ffe9c4'),
    sunIntensity: 2.28,
    hemiSky: new THREE.Color('#8aaed9'),
    hemiGround: new THREE.Color('#22241f'),
    hemiIntensity: 0.72,
    exposure: 0.94,
    starOpacity: 0.0,
    nightFactor: 0.04,
  },
  {
    t: 0.2,
    label: 'Evening',
    sunElevDeg: 14,
    sunAzimuthDeg: 182,
    zenith: new THREE.Color('#1d3f7a'),
    horizon: new THREE.Color('#e09e72'),
    sunGlow: new THREE.Color('#ffc178'),
    fog: new THREE.Color('#9b7f78'),
    fogDensity: 0.00066,
    sunLight: new THREE.Color('#ffcb94'),
    sunIntensity: 1.85,
    hemiSky: new THREE.Color('#7f83b0'),
    hemiGround: new THREE.Color('#1e1b18'),
    hemiIntensity: 0.62,
    exposure: 0.92,
    starOpacity: 0.04,
    nightFactor: 0.16,
  },
  {
    t: 0.28,
    label: 'Sunset',
    sunElevDeg: 3.8,
    sunAzimuthDeg: 204,
    zenith: new THREE.Color('#131f47'),
    horizon: new THREE.Color('#e6653d'),
    sunGlow: new THREE.Color('#ff7a3b'),
    fog: new THREE.Color('#5a3946'),
    fogDensity: 0.00078,
    sunLight: new THREE.Color('#ff7a47'),
    sunIntensity: 1.28,
    hemiSky: new THREE.Color('#664c6e'),
    hemiGround: new THREE.Color('#161216'),
    hemiIntensity: 0.48,
    exposure: 0.88,
    starOpacity: 0.25,
    nightFactor: 0.48,
  },
  {
    t: 0.35,
    label: 'Dusk',
    sunElevDeg: -3.5,
    sunAzimuthDeg: 218,
    zenith: new THREE.Color('#09112b'),
    horizon: new THREE.Color('#3b3a66'),
    sunGlow: new THREE.Color('#b05d68'),
    fog: new THREE.Color('#1a1f36'),
    fogDensity: 0.00088,
    sunLight: new THREE.Color('#6c7cb5'),
    sunIntensity: 0.56,
    hemiSky: new THREE.Color('#2d3961'),
    hemiGround: new THREE.Color('#0b0d14'),
    hemiIntensity: 0.34,
    exposure: 0.76,
    starOpacity: 0.62,
    nightFactor: 0.78,
  },
  {
    t: 0.47,
    label: 'Night',
    sunElevDeg: -22,
    sunAzimuthDeg: 245,
    zenith: new THREE.Color('#02040b'),
    horizon: new THREE.Color('#070d1a'),
    sunGlow: new THREE.Color('#5274a8'),
    fog: new THREE.Color('#050912'),
    fogDensity: 0.00105,
    sunLight: new THREE.Color('#5e82bd'),
    sunIntensity: 0.32,
    hemiSky: new THREE.Color('#121d36'),
    hemiGround: new THREE.Color('#040508'),
    hemiIntensity: 0.24,
    exposure: 0.64,
    starOpacity: 0.92,
    nightFactor: 1.0,
  },
  {
    t: 0.57,
    label: 'Pre-Dawn',
    sunElevDeg: -6.0,
    sunAzimuthDeg: 32,
    zenith: new THREE.Color('#060c21'),
    horizon: new THREE.Color('#273359'),
    sunGlow: new THREE.Color('#786c99'),
    fog: new THREE.Color('#13192b'),
    fogDensity: 0.0009,
    sunLight: new THREE.Color('#6f85b8'),
    sunIntensity: 0.48,
    hemiSky: new THREE.Color('#26365e'),
    hemiGround: new THREE.Color('#080b12'),
    hemiIntensity: 0.32,
    exposure: 0.74,
    starOpacity: 0.68,
    nightFactor: 0.82,
  },
  {
    t: 0.66,
    label: 'Sunrise',
    sunElevDeg: 4.5,
    sunAzimuthDeg: 52,
    zenith: new THREE.Color('#16295c'),
    horizon: new THREE.Color('#f2926d'),
    sunGlow: new THREE.Color('#ffb170'),
    fog: new THREE.Color('#6e5a6b'),
    fogDensity: 0.00078,
    sunLight: new THREE.Color('#ffa26e'),
    sunIntensity: 1.42,
    hemiSky: new THREE.Color('#7a73a8'),
    hemiGround: new THREE.Color('#171820'),
    hemiIntensity: 0.54,
    exposure: 0.9,
    starOpacity: 0.22,
    nightFactor: 0.46,
  },
  {
    t: 0.75,
    label: 'Morning',
    sunElevDeg: 26,
    sunAzimuthDeg: 74,
    zenith: new THREE.Color('#1952a6'),
    horizon: new THREE.Color('#a4cef2'),
    sunGlow: new THREE.Color('#fff0cf'),
    fog: new THREE.Color('#8ebee6'),
    fogDensity: 0.00056,
    sunLight: new THREE.Color('#fff2db'),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color('#87bff2'),
    hemiGround: new THREE.Color('#1f291e'),
    hemiIntensity: 0.76,
    exposure: 0.93,
    starOpacity: 0.0,
    nightFactor: 0.06,
  },
  {
    t: 0.86,
    label: 'Noon',
    sunElevDeg: 74,
    sunAzimuthDeg: 100,
    zenith: new THREE.Color('#1457b5'),
    horizon: new THREE.Color('#aad7fa'),
    sunGlow: new THREE.Color('#ffffff'),
    fog: new THREE.Color('#97c5ea'),
    fogDensity: 0.00046,
    sunLight: new THREE.Color('#fffcf2'),
    sunIntensity: 2.82,
    hemiSky: new THREE.Color('#92cbf8'),
    hemiGround: new THREE.Color('#273226'),
    hemiIntensity: 0.86,
    exposure: 0.92,
    starOpacity: 0.0,
    nightFactor: 0.0,
  },
  {
    t: 1.0,
    label: 'Day',
    sunElevDeg: 44,
    sunAzimuthDeg: 130,
    zenith: new THREE.Color('#1958ad'),
    horizon: new THREE.Color('#92c7f2'),
    sunGlow: new THREE.Color('#fff5d9'),
    fog: new THREE.Color('#86b8e3'),
    fogDensity: 0.00052,
    sunLight: new THREE.Color('#fff8eb'),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color('#84bef5'),
    hemiGround: new THREE.Color('#1f2a1e'),
    hemiIntensity: 0.8,
    exposure: 0.94,
    starOpacity: 0.0,
    nightFactor: 0.0,
  },
];

function createSoftStarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(220,235,255,0.65)');
  g.addColorStop(0.65, 'rgba(180,210,255,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyAndLightingRig {
  public readonly skyMesh: THREE.Mesh;
  public readonly starsPoints: THREE.Points;
  public readonly starTexture: THREE.CanvasTexture;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;
  public readonly cubeCamera: THREE.CubeCamera;
  public readonly cubeRenderTarget: THREE.WebGLCubeRenderTarget;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private lastEnvUpdateTime = -10;

  private readonly skyUniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunGlowColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uNightFactor: { value: number };
    uTime: { value: number };
  };

  private readonly _sunDir = new THREE.Vector3();
  private readonly _zenith = new THREE.Color();
  private readonly _horizon = new THREE.Color();
  private readonly _sunGlow = new THREE.Color();
  private readonly _fogColor = new THREE.Color();
  private readonly _sunLightColor = new THREE.Color();
  private readonly _hemiSky = new THREE.Color();
  private readonly _hemiGround = new THREE.Color();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, isSoftwareGl: boolean) {
    this.fog = new THREE.FogExp2('#86b8e3', 0.00055);
    scene.fog = this.fog;

    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color('#1958ad') },
      uHorizonColor: { value: new THREE.Color('#92c7f2') },
      uSunGlowColor: { value: new THREE.Color('#fff5d9') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    };

    const skyGeo = new THREE.SphereGeometry(2600, 36, 28);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunGlowColor;
        uniform vec3 uSunDir;
        uniform float uNightFactor;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float cloudFbm(vec2 p) {
          float v = 0.0;
          v += 0.55 * noise2(p);
          v += 0.30 * noise2(p * 2.13 + vec2(4.2, 1.7));
          v += 0.15 * noise2(p * 4.41 - vec2(2.8, 5.1));
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.15, 1.0);
          float horizonBand = pow(1.0 - clamp(abs(h), 0.0, 1.0), 3.2);
          vec3 sky = mix(uHorizonColor, uZenithColor, smoothstep(0.0, 0.62, max(h, 0.0)));

          vec3 sunNorm = normalize(uSunDir);
          // Smooth Mie solar scattering & soft crisp disc when sun is near/above horizon
          float sunDot = max(dot(dir, sunNorm), 0.0);
          float dayMask = 1.0 - smoothstep(0.55, 0.95, uNightFactor);
          float halo = (pow(sunDot, 8.0) * 0.38 + pow(sunDot, 64.0) * 0.55) * (0.18 + 0.82 * dayMask);
          float disc = smoothstep(0.99935, 0.9998, sunDot) * dayMask;
          sky += uSunGlowColor * (halo * (0.45 + 0.55 * horizonBand) + disc * 3.0);

          // Soft nocturnal moon disc & silver-blue corona opposite the setting sun
          vec3 moonDir = normalize(vec3(-sunNorm.x * 0.72, 0.42, -sunNorm.z * 0.72));
          float moonDot = max(dot(dir, moonDir), 0.0);
          float moonMask = smoothstep(0.32, 0.88, uNightFactor);
          float moonHalo = pow(moonDot, 42.0) * 0.18 * moonMask;
          float moonDisc = smoothstep(0.99955, 0.99978, moonDot) * moonMask;
          sky += vec3(0.78, 0.86, 1.0) * (moonHalo + moonDisc * 1.15);

          // High-altitude wispy cirrus cloud layer tinted cleanly by sun/sunset/moonlight
          if (h > 0.03) {
            vec2 cloudUv = dir.xz / (h + 0.18) * 1.25 + vec2(uTime * 0.0028, uTime * 0.0012);
            float c = cloudFbm(cloudUv);
            float wisp = smoothstep(0.54, 0.86, c) * smoothstep(0.03, 0.24, h) * (1.0 - smoothstep(0.65, 0.98, h));
            vec3 dayCloud = mix(uHorizonColor * 1.06, uSunGlowColor * 1.08, pow(sunDot, 3.0) * 0.65 + 0.2);
            vec3 nightCloud = vec3(0.06, 0.09, 0.16) + vec3(0.14, 0.18, 0.26) * pow(moonDot, 4.0);
            vec3 cloudCol = mix(dayCloud, nightCloud, smoothstep(0.35, 0.92, uNightFactor));
            sky = mix(sky, cloudCol, wisp * mix(0.34, 0.20, uNightFactor));
          }

          if (h < 0.0) {
            sky = mix(uHorizonColor, uHorizonColor * 0.35, clamp(-h * 5.0, 0.0, 1.0));
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // Subtle high-altitude circular star pinpoints (alpha radial sprite, zero square pixels!)
    this.starTexture = createSoftStarTexture();
    const starCount = 720;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      // Only high sky above mountain horizons (cos(phi) in 0.18..1.0)
      const phi = Math.acos(0.18 + Math.random() * 0.82);
      const r = 2400;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      map: this.starTexture,
      size: 6.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      alphaTest: 0.02,
      depthWrite: false,
      fog: false,
    });
    this.starsPoints = new THREE.Points(starGeo, starMat);
    this.starsPoints.frustumCulled = false;
    scene.add(this.starsPoints);

    // Primary Key Sun/Moon DirectionalLight with tight moving shadow frustum
    this.sunLight = new THREE.DirectionalLight('#fff8eb', 2.55);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const shadowBound = 42;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 190;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#84bef5', '#1f2a1e', 0.8);
    scene.add(this.hemiLight);

    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(isSoftwareGl ? 64 : 128, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      type: THREE.HalfFloatType,
    });
    this.cubeCamera = new THREE.CubeCamera(1.5, 2800, this.cubeRenderTarget);
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileCubemapShader();
  }

  /**
   * Pre-bakes the scene environment cubemap once at load time, warming all PBR reflections.
   * Disables continuous real-time cubemap re-renders so frame pacing remains rock solid.
   */
  public prebakeEnvironment(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    carPosition: THREE.Vector3,
    carRoot?: THREE.Object3D | null,
  ): void {
    const prevVis = carRoot ? carRoot.visible : true;
    if (carRoot) carRoot.visible = false;

    this.skyMesh.position.copy(carPosition);
    this.cubeCamera.position.set(carPosition.x, carPosition.y + 1.15, carPosition.z);
    this.cubeCamera.update(renderer, scene);

    if (carRoot) carRoot.visible = prevVis;

    const nextEnv = this.pmremGenerator.fromCubemap(this.cubeRenderTarget.texture);
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.envRenderTarget = nextEnv;
    scene.environment = nextEnv.texture;
    scene.environmentIntensity = 1.05;

    // Free resources allocated for live cubemaps
    try {
      this.cubeRenderTarget.dispose();
    } catch {}
    try {
      this.pmremGenerator.dispose();
    } catch {}
  }

  public update(
    normalizedTime: number,
    carPosition: THREE.Vector3,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    carRoot: THREE.Object3D | null,
    elapsedWallSec: number,
    isSoftwareGl: boolean,
  ): SolarPhaseInfo {
    const t = ((normalizedTime % 1) + 1) % 1;
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (t >= KEYFRAMES[i].t && t <= KEYFRAMES[i + 1].t) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, k1.t - k0.t);
    const rawAlpha = (t - k0.t) / span;
    // Ultra-smooth cosine C1-continuous blending across the 20-minute sky cycle
    const alpha = 0.5 - 0.5 * Math.cos(rawAlpha * Math.PI);

    const elevDeg = THREE.MathUtils.lerp(k0.sunElevDeg, k1.sunElevDeg, alpha);
    const azimDeg = THREE.MathUtils.lerp(k0.sunAzimuthDeg, k1.sunAzimuthDeg, alpha);
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const azimRad = THREE.MathUtils.degToRad(azimDeg);

    const activeElevRad = elevDeg < -2 ? THREE.MathUtils.degToRad(34) : Math.max(0.08, elevRad);
    this._sunDir
      .set(
        Math.cos(elevRad) * Math.sin(azimRad),
        Math.sin(elevRad),
        Math.cos(elevRad) * Math.cos(azimRad),
      )
      .normalize();

    this._zenith.copy(k0.zenith).lerp(k1.zenith, alpha);
    this._horizon.copy(k0.horizon).lerp(k1.horizon, alpha);
    this._sunGlow.copy(k0.sunGlow).lerp(k1.sunGlow, alpha);
    this._fogColor.copy(k0.fog).lerp(k1.fog, alpha);
    this._sunLightColor.copy(k0.sunLight).lerp(k1.sunLight, alpha);
    this._hemiSky.copy(k0.hemiSky).lerp(k1.hemiSky, alpha);
    this._hemiGround.copy(k0.hemiGround).lerp(k1.hemiGround, alpha);

    const nightFactor = THREE.MathUtils.lerp(k0.nightFactor, k1.nightFactor, alpha);
    const starOpacity = THREE.MathUtils.lerp(k0.starOpacity, k1.starOpacity, alpha);

    this.skyUniforms.uZenithColor.value.copy(this._zenith);
    this.skyUniforms.uHorizonColor.value.copy(this._horizon);
    this.skyUniforms.uSunGlowColor.value.copy(this._sunGlow);
    this.skyUniforms.uSunDir.value.copy(this._sunDir);
    this.skyUniforms.uNightFactor.value = nightFactor;
    this.skyUniforms.uTime.value = elapsedWallSec;

    this.skyMesh.position.copy(carPosition);
    this.starsPoints.position.copy(carPosition);
    this.starsPoints.visible = starOpacity > 0.02;
    (this.starsPoints.material as THREE.PointsMaterial).opacity = starOpacity;

    this.fog.color.copy(this._fogColor);
    this.fog.density = THREE.MathUtils.lerp(k0.fogDensity, k1.fogDensity, alpha);

    const lightDirX = Math.cos(activeElevRad) * Math.sin(azimRad);
    const lightDirY = Math.sin(activeElevRad);
    const lightDirZ = Math.cos(activeElevRad) * Math.cos(azimRad);
    this.sunLight.position.set(
      carPosition.x + lightDirX * 85,
      carPosition.y + lightDirY * 85,
      carPosition.z + lightDirZ * 85,
    );
    this.sunLight.target.position.copy(carPosition);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.color.copy(this._sunLightColor);
    this.sunLight.intensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, alpha);

    this.hemiLight.color.copy(this._hemiSky);
    this.hemiLight.groundColor.copy(this._hemiGround);
    this.hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, alpha);

    renderer.toneMappingExposure = THREE.MathUtils.lerp(k0.exposure, k1.exposure, alpha);

    // Modulate prebaked environment reflection intensity with day/night cycle (zero runtime GPU stall)
    scene.environmentIntensity = THREE.MathUtils.lerp(1.05, 0.28, nightFactor);

    const label = rawAlpha < 0.5 ? k0.label : k1.label;
    return {
      normalizedTime: t,
      label,
      nightFactor,
      sunElevationDeg: elevDeg,
    };
  }

  public dispose() {
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.starsPoints.geometry.dispose();
    (this.starsPoints.material as THREE.Material).dispose();
    this.starTexture.dispose();
    try {
      this.cubeRenderTarget.dispose();
    } catch {}
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    try {
      this.pmremGenerator.dispose();
    } catch {}
  }
}
