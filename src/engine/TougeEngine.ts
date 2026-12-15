import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { F40Physics, F40Telemetry } from '../sim/f40Physics';
import { TougeTrack } from '../sim/tougeTrack';
import { SkyAndLightingRig, SolarPhaseInfo } from './skyAndLighting';
import { TougeWorld } from './tougeWorld';
import { F40CarRig } from './f40Rig';
import { createSpeedOpticsPass } from './speedOpticsPass';
import { F40AudioEngine } from '../audio/f40Audio';

export type CameraPov = 'chase' | 'cockpit';
export type ResolutionTier = '1080p' | '1440p' | '4k';

export interface LoadStatus {
  phase: 'f40' | 'trees' | 'shaders' | 'ready' | 'error';
  progress: number; // 0..1
  message: string;
}

export interface EngineCallbacks {
  onLoadStatus: (status: LoadStatus) => void;
  onTelemetry: (telemetry: F40Telemetry, solar: SolarPhaseInfo) => void;
  onContextLost: (lost: boolean) => void;
  onPovChange?: (pov: CameraPov) => void;
  onGamepadChange?: (connected: boolean, label: string | null) => void;
  onRequestMenu?: () => void;
  onRequestStart?: () => void;
}

const TARGET_HEIGHTS: Record<ResolutionTier, number> = {
  '1080p': 1080,
  '1440p': 1440,
  '4k': 2160,
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TougeEngine {
  public readonly isSoftwareGl: boolean;
  public readonly track: TougeTrack;
  public readonly physics: F40Physics;
  public readonly audio = new F40AudioEngine();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private speedPass: ShaderPass | null = null;
  private fxaaPass: ShaderPass | null = null;

  private readonly skyRig: SkyAndLightingRig;
  private readonly world: TougeWorld;
  private readonly carRig: F40CarRig;

  // Camera & optics state
  private pov: CameraPov = 'chase';
  private resolutionTier: ResolutionTier = '1440p';
  private solarTime = 0.02; // Starts in morning daylight -> smoothly cycles across 20 minutes
  private readonly fullCycleSec = 1200; // Full 20-minute Day -> Sunset -> Night -> Sunrise -> Noon -> Day cycle

  // Chase camera spring state
  private chaseCamPos = new THREE.Vector3();
  private chaseLookPos = new THREE.Vector3();
  private smoothedFov = 64;
  private smoothedRoll = 0;

  // Driver keyboard & PS5 DualSense controller state
  private keys = new Set<string>();
  private gamepadIndex: number | null = null;
  private gamepadLabel: string | null = null;
  private prevPadButtons: boolean[] = [];
  private lastHapticMs = 0;
  private frameId = 0;
  private lastTimeMs = 0;
  private physicsAccum = 0;
  private elapsedWallSec = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private contextLost = false;
  private drivingActive = false;

  // Reusable math scratchpad (zero GC inside render loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _v4 = new THREE.Vector3();
  private readonly _v5 = new THREE.Vector3();

  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private inputSettings = {
    steeringSensitivity: 1.0,
    stickDeadzone: 0.06,
    steeringSmoothing: 0.15,
    ffbIntensity: 80,
  };

  public setInputSettings(settings: { steeringSensitivity: number; stickDeadzone: number; steeringSmoothing: number; ffbIntensity: number }) {
    this.inputSettings = settings;
  }

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(64, w / Math.max(1, h), 0.06, 3200);

    this.track = new TougeTrack();
    this.physics = new F40Physics(this.track);
    this.skyRig = new SkyAndLightingRig(this.scene, this.renderer, this.isSoftwareGl);
    this.world = new TougeWorld(this.track, this.renderer, this.isSoftwareGl);
    this.scene.add(this.world.group);

    this.carRig = new F40CarRig();
    this.scene.add(this.carRig.root);

    if (!this.isSoftwareGl) {
      this.setupPostProcessing();
    }
    this.applyResolutionTier(this.resolutionTier);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('gamepadconnected', this.handleGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
    this.syncConnectedGamepad();

    // Snap initial chase camera behind car
    const tel = this.physics.getTelemetry();
    this.resetCameraBehindCar(tel);
  }

  private setupPostProcessing() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    const composer = new EffectComposer(this.renderer, renderTarget);

    composer.addPass(new RenderPass(this.scene, this.camera));

    // High threshold keeps bloom strictly on headlights, tail lights, exhaust flame & sun disc
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.22, 1.18);
    composer.addPass(bloom);

    const speedPass = createSpeedOpticsPass();
    composer.addPass(speedPass);

    composer.addPass(new OutputPass());

    const fxaa = new ShaderPass(FXAAShader);
    composer.addPass(fxaa);

    this.composer = composer;
    this.bloomPass = bloom;
    this.speedPass = speedPass;
    this.fxaaPass = fxaa;
  }

  public applyResolutionTier(tier: ResolutionTier) {
    this.resolutionTier = tier;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
      return;
    }

    // Compute supersampling ratio so internal framebuffer scales up toward 1080p / 1440p / 4K
    const targetH = TARGET_HEIGHTS[tier];
    const desiredScale = THREE.MathUtils.clamp(targetH / h, 1.0, 2.25);
    const pr = Math.min(Math.max(window.devicePixelRatio, 1) * (desiredScale > 1.01 ? 1 : 1), desiredScale);

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    const effW = Math.round(w * pr);
    const effH = Math.round(h * pr);
    if (this.speedPass) {
      this.speedPass.uniforms.uResolution.value.set(effW, effH);
    }
    if (this.fxaaPass) {
      this.fxaaPass.uniforms.resolution.value.set(1 / Math.max(1, effW), 1 / Math.max(1, effH));
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(effW, effH);
    }
  }

  public async loadAllAssets(): Promise<void> {
    try {
      this.callbacks.onLoadStatus({
        phase: 'f40',
        progress: 0.04,
        message: 'Loading LB-Works Ferrari F40 model...',
      });

      await this.carRig.load(this.isSoftwareGl, (ratio) => {
        this.callbacks.onLoadStatus({
          phase: 'f40',
          progress: 0.04 + ratio * 0.54,
          message: `Streaming Ferrari F40 GLB (${Math.round(ratio * 100)}%)`,
        });
      });

      this.callbacks.onLoadStatus({
        phase: 'trees',
        progress: 0.6,
        message: 'Loading dense pine, spruce, birch & bamboo forests...',
      });

      await this.world.loadAndPopulateTrees(this.track, this.isSoftwareGl, (done, total) => {
        this.callbacks.onLoadStatus({
          phase: 'trees',
          progress: 0.6 + (done / total) * 0.32,
          message: `Instancing mountain flora (${done}/${total})`,
        });
      });

      this.callbacks.onLoadStatus({
        phase: 'shaders',
        progress: 0.95,
        message: 'Compiling reflections & speed optics shaders...',
      });

      // Pre-bake environment cubemap and compile all shaders at load time (eliminates live cubemap stalls)
      const tel = this.physics.getTelemetry();
      this.carRig.update(tel, 0, false);
      this.skyRig.prebakeEnvironment(this.renderer, this.scene, tel.position, this.carRig.root);
      this.skyRig.update(this.solarTime, tel.position, this.renderer, this.scene, this.carRig.root, 0, this.isSoftwareGl);
      this.world.updateActiveChunks(this.physics.trackS);
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this.callbacks.onLoadStatus({
        phase: 'ready',
        progress: 1.0,
        message: 'Ready on the mountain ridge',
      });
    } catch (err) {
      console.error('Asset loading failure:', err);
      this.callbacks.onLoadStatus({
        phase: 'error',
        progress: 0,
        message: err instanceof Error ? err.message : 'Failed to load 3D assets',
      });
    }
  }

  public startLoop() {
    if (this.frameId) return;
    this.lastTimeMs = performance.now();
    this.tick();
  }

  public setDrivingActive(active: boolean) {
    this.drivingActive = active;
    if (active) {
      this.audio.resetTransientState(this.physics.gear);
      this.audio.setEngineSuspended(false);
      this.audio.unlockAndStart().catch(() => {});
    } else {
      this.keys.clear();
      this.audio.setEngineSuspended(true);
    }
  }

  public setPov(next: CameraPov) {
    this.pov = next;
    if (next === 'chase') {
      this.resetCameraBehindCar(this.physics.getTelemetry());
    }
    this.callbacks.onPovChange?.(next);
  }

  public togglePov(): CameraPov {
    const next: CameraPov = this.pov === 'chase' ? 'cockpit' : 'chase';
    this.setPov(next);
    return next;
  }

  public restartRun() {
    this.physics.resetToStart();
    this.audio.resetTransientState(this.physics.gear);
    this.solarTime = 0.02;
    this.world.updateActiveChunks(this.physics.trackS);
    this.resetCameraBehindCar(this.physics.getTelemetry());
  }

  private resetCameraBehindCar(tel: F40Telemetry) {
    const fx = Math.sin(tel.headingRad);
    const fz = Math.cos(tel.headingRad);
    this.chaseCamPos.set(
      tel.position.x - fx * 4.9,
      tel.position.y + 1.55,
      tel.position.z - fz * 4.9,
    );
    this.chaseLookPos.set(
      tel.position.x + fx * 6.0,
      tel.position.y + 0.92,
      tel.position.z + fz * 6.0,
    );
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyResolutionTier(this.resolutionTier);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.callbacks.onContextLost(false);
  };

  private handleGamepadConnected = (e: GamepadEvent) => {
    this.gamepadIndex = e.gamepad.index;
    this.gamepadLabel = e.gamepad.id;
    this.prevPadButtons = e.gamepad.buttons.map((b) => b.pressed);
    this.callbacks.onGamepadChange?.(true, e.gamepad.id);
  };

  private handleGamepadDisconnected = (e: GamepadEvent) => {
    if (this.gamepadIndex === e.gamepad.index) {
      this.gamepadIndex = null;
      this.gamepadLabel = null;
      this.prevPadButtons = [];
      this.syncConnectedGamepad();
      if (this.gamepadIndex === null) {
        this.callbacks.onGamepadChange?.(false, null);
      }
    }
  };

  private syncConnectedGamepad(): Gamepad | null {
    const pads = navigator.getGamepads?.();
    if (!pads) return null;

    if (this.gamepadIndex !== null) {
      const current = pads[this.gamepadIndex];
      if (current && current.connected) {
        return current;
      }
    }

    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) {
        this.gamepadIndex = p.index;
        if (this.gamepadLabel !== p.id) {
          this.gamepadLabel = p.id;
          this.callbacks.onGamepadChange?.(true, p.id);
        }
        return p;
      }
    }

    if (this.gamepadLabel !== null) {
      this.gamepadIndex = null;
      this.gamepadLabel = null;
      this.callbacks.onGamepadChange?.(false, null);
    }
    return null;
  }

  private triggerHaptic(weak: number, strong: number, durationMs: number) {
    const now = performance.now();
    if (now - this.lastHapticMs < 55) return;
    const pad = this.syncConnectedGamepad();
    if (!pad) return;
    const actuator = (
      pad as unknown as {
        vibrationActuator?: {
          playEffect?: (type: string, opts: Record<string, number>) => Promise<void>;
        };
      }
    ).vibrationActuator;
    if (actuator?.playEffect) {
      this.lastHapticMs = now;
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: THREE.MathUtils.clamp(weak, 0, 1),
          strongMagnitude: THREE.MathUtils.clamp(strong, 0, 1),
        })
        .catch(() => {});
    }
  }

  private pollGamepadActions(pad: Gamepad | null) {
    if (!pad) return;

    const justPressed = (idx: number): boolean => {
      const cur = Boolean(pad.buttons[idx]?.pressed);
      const prev = Boolean(this.prevPadButtons[idx]);
      return cur && !prev;
    };

    if (!this.drivingActive) {
      // Cross (X) launches drive from the showroom menu
      if (justPressed(0)) {
        this.callbacks.onRequestStart?.();
      }
    } else {
      // Options button returns to Main Menu
      if (justPressed(9)) {
        this.callbacks.onRequestMenu?.();
      }
      // Triangle toggles 1st Cockpit / 3rd Wide Chase
      if (justPressed(3)) {
        this.togglePov();
      }
      // Create/Share or D-Pad Down restarts run
      if (justPressed(8) || justPressed(13)) {
        this.restartRun();
      }
      if (!this.physics.finished) {
        // R1 upshift, L1 downshift
        if (justPressed(5)) {
          if (this.physics.upshift()) {
            this.triggerHaptic(0.32, 0.14, 65);
          }
        }
        if (justPressed(4)) {
          if (this.physics.downshift()) {
            this.triggerHaptic(0.22, 0.28, 75);
          }
        }
      }
    }

    for (let i = 0; i < pad.buttons.length; i++) {
      this.prevPadButtons[i] = Boolean(pad.buttons[i]?.pressed);
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.drivingActive) return;
    const code = e.code;

    // Prevent page scroll on space/arrows
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      // Single-press manual gear shifts & camera/menu actions
      if (code === 'Escape') {
        this.callbacks.onRequestMenu?.();
      } else if (code === 'KeyE' || code === 'ShiftRight' || code === 'ShiftLeft') {
        this.physics.upshift();
      } else if (code === 'KeyQ' || code === 'ControlLeft' || code === 'ControlRight') {
        this.physics.downshift();
      } else if (code === 'Digit1') this.physics.setDirectGear(1);
      else if (code === 'Digit2') this.physics.setDirectGear(2);
      else if (code === 'Digit3') this.physics.setDirectGear(3);
      else if (code === 'Digit4') this.physics.setDirectGear(4);
      else if (code === 'Digit5') this.physics.setDirectGear(5);
      else if (code === 'KeyN') this.physics.setDirectGear(0);
      else if (code === 'KeyX') this.physics.setDirectGear(-1);
      else if (code === 'KeyC') {
        this.togglePov();
      } else if (code === 'KeyR') {
        this.restartRun();
      }
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readDriverInput(pad: Gamepad | null) {
    if (!this.drivingActive || this.physics.finished) {
      return {
        throttle: 0,
        brake: this.physics.finished ? 0.65 : 0,
        steer: 0,
        handbrake: false,
      };
    }

    const deadzone = this.inputSettings.stickDeadzone;
    const sensitivity = this.inputSettings.steeringSensitivity;

    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kbSteer = (right - left) * sensitivity; // -1 = Left (A), +1 = Right (D)
    const kbHandbrake = this.keys.has('Space');

    let padThrottle = 0;
    let padBrake = 0;
    let padSteer = 0;
    let padHandbrake = false;

    if (pad) {
      // PS5 DualSense: R2 = buttons[7], L2 = buttons[6], Left Stick X = axes[0], Circle = buttons[1]
      const rawR2 = pad.buttons[7]?.value ?? 0;
      const rawL2 = pad.buttons[6]?.value ?? 0;
      padThrottle = rawR2 > 0.02 ? Math.pow(rawR2, 1.15) : 0;
      padBrake = rawL2 > 0.02 ? Math.pow(rawL2, 1.15) : 0;
      padHandbrake = Boolean(pad.buttons[1]?.pressed || pad.buttons[2]?.pressed);

      const rawX = pad.axes[0] ?? 0;
      const absX = Math.abs(rawX);
      if (absX > deadzone) {
        const norm = (absX - deadzone) / Math.max(0.01, 1 - deadzone);
        // High-precision micro-adjustment curve scaled by sensitivity
        padSteer = Math.sign(rawX) * (0.24 * norm + 0.76 * Math.pow(norm, 2.35)) * sensitivity;
      }
    }

    const usingGamepad = Boolean(pad);

    return {
      throttle: Math.max(kbThrottle, padThrottle),
      brake: Math.max(kbBrake, padBrake),
      steer: THREE.MathUtils.clamp(kbSteer + padSteer, -1, 1),
      handbrake: kbHandbrake || padHandbrake,
      isGamepad: usingGamepad,
    };
  }

  private updateCameraAndSpeedOptics(tel: F40Telemetry, dt: number) {
    const speedNorm = THREE.MathUtils.clamp(tel.speedKmh / 310, 0, 1);
    const boostNorm = THREE.MathUtils.clamp(tel.boostBar / 1.1, 0, 1);

    if (this.pov === 'cockpit') {
      // 1st-Person Cockpit POV inside the LB-Works F40 cabin
      this.carRig.getCockpitWorldTransform(this._v1, this._v2, this._v5, tel);

      // Subtle high-speed suspension micro-vibration
      const vibAmp = speedNorm * 0.0025;
      this._v1.x += Math.sin(this.elapsedWallSec * 52) * vibAmp;
      this._v1.y += Math.cos(this.elapsedWallSec * 67) * vibAmp * 0.8;

      this.camera.position.copy(this._v1);
      this.camera.up.copy(this._v5);
      this.camera.lookAt(this._v2);

      // Balanced wide cabin FOV so steering wheel, live 3D Veglia dials & touge corners stay cleanly framed
      const targetFov = 74 + speedNorm * 9 + boostNorm * 2.0 + tel.shiftKickPulse * 1.4;
      this.smoothedFov = THREE.MathUtils.damp(this.smoothedFov, targetFov, 10, dt);
      this.camera.fov = this.smoothedFov;
      this.camera.updateProjectionMatrix();

      if (this.speedPass) {
        this.speedPass.uniforms.uFisheye.value = 0.02 + speedNorm * 0.06;
        this.speedPass.uniforms.uMotionBlur.value = Math.pow(speedNorm, 1.8) * 0.45 + tel.shiftKickPulse * 0.2;
        this.speedPass.uniforms.uChromatic.value = 0.0006 + speedNorm * 0.0018;
        this.speedPass.uniforms.uVignette.value = 0.12 + speedNorm * 0.16;
        this.speedPass.uniforms.uShiftPulse.value = tel.shiftKickPulse;
        this.speedPass.uniforms.uImpactPulse.value = tel.guardrailImpactPulse;
      }
    } else {
      // 3rd-Person Wide Chase POV (Full-screen fisheye speed exaggeration + dynamic pullback)
      const fx = Math.sin(tel.headingRad);
      const fz = Math.cos(tel.headingRad);
      // Matches driverRight = forward x up = (-cos(h), 0, sin(h))
      const rx = -Math.cos(tel.headingRad);
      const rz = Math.sin(tel.headingRad);

      const pullBackDist = 4.45 + speedNorm * 1.45 + boostNorm * 0.50 - tel.brake * 0.42 + tel.shiftKickPulse * 0.38;
      const camHeight = 1.42 - speedNorm * 0.15 + tel.longitudinalG * 0.05;

      // Slight lateral lag swing into touge hairpins
      const lateralLag = THREE.MathUtils.clamp(-tel.lateralG * 0.36, -0.52, 0.52);

      const desiredPos = this._v3.set(
        tel.position.x - fx * pullBackDist + rx * lateralLag,
        tel.position.y + camHeight,
        tel.position.z - fz * pullBackDist + rz * lateralLag,
      );

      const desiredLook = this._v4.set(
        tel.position.x + fx * (5.5 + speedNorm * 4.0),
        tel.position.y + 0.88 - speedNorm * 0.1,
        tel.position.z + fz * (5.5 + speedNorm * 4.0),
      );

      const posLambda = 16 + speedNorm * 12;
      this.chaseCamPos.x = THREE.MathUtils.damp(this.chaseCamPos.x, desiredPos.x, posLambda, dt);
      this.chaseCamPos.y = THREE.MathUtils.damp(this.chaseCamPos.y, desiredPos.y, posLambda * 0.85, dt);
      this.chaseCamPos.z = THREE.MathUtils.damp(this.chaseCamPos.z, desiredPos.z, posLambda, dt);

      this.chaseLookPos.x = THREE.MathUtils.damp(this.chaseLookPos.x, desiredLook.x, 22, dt);
      this.chaseLookPos.y = THREE.MathUtils.damp(this.chaseLookPos.y, desiredLook.y, 20, dt);
      this.chaseLookPos.z = THREE.MathUtils.damp(this.chaseLookPos.z, desiredLook.z, 22, dt);

      // Micro road surface rumble at high speed
      const shake = (speedNorm * speedNorm) * 0.012 + tel.guardrailImpactPulse * 0.07;
      this.camera.position.set(
        this.chaseCamPos.x + (Math.random() - 0.5) * shake,
        this.chaseCamPos.y + (Math.random() - 0.5) * shake,
        this.chaseCamPos.z + (Math.random() - 0.5) * shake,
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.chaseLookPos);

      // Dynamic camera roll into corners
      this.smoothedRoll = THREE.MathUtils.damp(this.smoothedRoll, -tel.lateralG * 0.04, 9, dt);
      this.camera.rotateZ(this.smoothedRoll);

      // Wide FOV expansion (68 deg -> 96 deg at 300+ km/h)
      const targetFov = 68 + Math.pow(speedNorm, 1.1) * 24 + boostNorm * 3.0 + tel.shiftKickPulse * 2.8;
      this.smoothedFov = THREE.MathUtils.damp(this.smoothedFov, targetFov, 7.5, dt);
      this.camera.fov = this.smoothedFov;
      this.camera.updateProjectionMatrix();

      if (this.speedPass) {
        // Edge-normalized wide chase fisheye distortion (100% viewport fill, zero dark borders)
        this.speedPass.uniforms.uFisheye.value = 0.18 + Math.pow(speedNorm, 1.1) * 0.42 + boostNorm * 0.08;
        this.speedPass.uniforms.uMotionBlur.value = Math.pow(speedNorm, 1.45) * 0.82 + tel.shiftKickPulse * 0.35;
        this.speedPass.uniforms.uChromatic.value = 0.001 + Math.pow(speedNorm, 1.5) * 0.0036;
        this.speedPass.uniforms.uVignette.value = 0.14 + speedNorm * 0.24;
        this.speedPass.uniforms.uShiftPulse.value = tel.shiftKickPulse;
        this.speedPass.uniforms.uImpactPulse.value = tel.guardrailImpactPulse;
      }
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.elapsedWallSec += rawDt;

    if (!this.contextLost) {
      // Advance continuous 20-minute astronomical day/sunset/night/sunrise/noon cycle
      const cycleRate = this.drivingActive ? 1 / this.fullCycleSec : 1 / (this.fullCycleSec * 2.0);
      this.solarTime = (this.solarTime + rawDt * cycleRate) % 1;

      const pad = this.syncConnectedGamepad();
      this.pollGamepadActions(pad);

      const input = this.readDriverInput(pad);
      const fixedStep = 1 / 120;
      this.physicsAccum = Math.min(0.05, this.physicsAccum + rawDt);
      while (this.physicsAccum >= fixedStep) {
        this.physics.step(fixedStep, input);
        this.physicsAccum -= fixedStep;
      }

      const telemetry = this.physics.getTelemetry();
      if (this.drivingActive && pad) {
        if (telemetry.guardrailImpactPulse > 0.3) {
          this.triggerHaptic(0.4, telemetry.guardrailImpactPulse * 0.88, 95);
        } else if (telemetry.onKerb && telemetry.speedKmh > 35) {
          this.triggerHaptic(0.24, 0.16, 45);
        } else if (telemetry.slipRatio > 0.3 && telemetry.speedKmh > 40) {
          const rumble = Math.min(0.4, (telemetry.slipRatio - 0.3) * 0.55);
          this.triggerHaptic(rumble, rumble * 0.4, 60);
        }
      }

      const solar = this.skyRig.update(
        this.solarTime,
        telemetry.position,
        this.renderer,
        this.scene,
        this.carRig.root,
        this.elapsedWallSec,
        this.isSoftwareGl,
      );

      const isCockpit = this.drivingActive && this.pov === 'cockpit';
      this.world.setNightIntensity(solar.nightFactor);
      this.world.updateActiveChunks(this.physics.trackS);
      this.world.updateEffects(telemetry, rawDt, solar.nightFactor);
      this.carRig.update(telemetry, solar.nightFactor, isCockpit, this.elapsedWallSec);

      if (this.drivingActive) {
        this.updateCameraAndSpeedOptics(telemetry, rawDt);
        this.audio.update(telemetry, isCockpit);
      } else {
        // Pre-drive cinematic showroom sweep around the F40 on the mountain ridge
        const orbitAngle = this.elapsedWallSec * 0.22;
        this.camera.position.set(
          telemetry.position.x + Math.sin(orbitAngle) * 5.3,
          telemetry.position.y + 1.55 + Math.sin(orbitAngle * 0.7) * 0.25,
          telemetry.position.z + Math.cos(orbitAngle) * 5.3,
        );
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(
          telemetry.position.x,
          telemetry.position.y + 0.65,
          telemetry.position.z,
        );
        this.camera.fov = 48;
        this.camera.updateProjectionMatrix();
        if (this.speedPass) {
          this.speedPass.uniforms.uFisheye.value = 0;
          this.speedPass.uniforms.uMotionBlur.value = 0;
          this.speedPass.uniforms.uChromatic.value = 0.0004;
          this.speedPass.uniforms.uVignette.value = 0.12;
          this.speedPass.uniforms.uShiftPulse.value = 0;
          this.speedPass.uniforms.uImpactPulse.value = 0;
        }
      }

      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }

      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 1 / 30) {
        this.hudEmitAccum = 0;
        this.callbacks.onTelemetry(telemetry, solar);
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.skyRig.dispose();
    this.world.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
