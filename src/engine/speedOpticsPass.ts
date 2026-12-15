import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const SpeedOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uFisheye: { value: 0.0 },
    uMotionBlur: { value: 0.0 },
    uChromatic: { value: 0.0008 },
    uVignette: { value: 0.14 },
    uShiftPulse: { value: 0.0 },
    uImpactPulse: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uFisheye;
    uniform float uMotionBlur;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uShiftPulse;
    uniform float uImpactPulse;
    varying vec2 vUv;

    // Edge-safe wide fisheye distortion: fills 100% of viewport with zero black bars
    vec2 fisheyeFill(vec2 uv, float k) {
      if (k <= 0.0001) return uv;
      vec2 p = uv * 2.0 - 1.0;
      float aspect = uResolution.x / max(1.0, uResolution.y);
      p.x *= aspect;
      float r2 = dot(p, p);
      float maxR2 = aspect * aspect + 1.0;
      float strength = k * 0.16;
      // Normalizing by corner radius guarantees uv stays strictly inside [0, 1]
      p *= (1.0 + strength * r2) / (1.0 + strength * maxR2);
      p.x /= aspect;
      return clamp(p * 0.5 + 0.5, 0.0005, 0.9995);
    }

    void main() {
      vec2 uv = fisheyeFill(vUv, uFisheye);
      vec2 dir = uv - vec2(0.5);
      float dist = length(dir);
      float edgeMask = smoothstep(0.20, 0.78, dist);

      // Radial speed motion blur concentrated strictly on outer periphery so center stays razor crisp
      vec3 accum = vec3(0.0);
      if (uMotionBlur > 0.002 && edgeMask > 0.01) {
        const int SAMPLES = 8;
        float blurStep = uMotionBlur * edgeMask * 0.036;
        for (int i = 0; i < SAMPLES; i++) {
          float fi = float(i) / float(SAMPLES - 1);
          vec2 sUv = clamp(uv - dir * (fi * blurStep), 0.001, 0.999);
          accum += texture2D(tDiffuse, sUv).rgb;
        }
        accum /= float(SAMPLES);
      } else {
        accum = texture2D(tDiffuse, uv).rgb;
      }

      // Subtle optical edge chromatic aberration (spikes briefly on manual shift)
      float ca = (uChromatic + uShiftPulse * 0.0045) * edgeMask;
      vec2 caOffset = dir * ca;
      float r = texture2D(tDiffuse, clamp(uv + caOffset, 0.001, 0.999)).r;
      float b = texture2D(tDiffuse, clamp(uv - caOffset, 0.001, 0.999)).b;
      vec3 color = vec3(
        mix(accum.r, r, 0.65),
        accum.g,
        mix(accum.b, b, 0.65)
      );

      // Subtle shift-kick punch
      color *= 1.0 + uShiftPulse * 0.04;

      // Gentle optical vignette without darkening the image
      float vig = smoothstep(1.02, 0.34, dist * (1.0 + uVignette * 0.35));
      color *= mix(1.0 - uVignette * 0.32, 1.0, vig);

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export function createSpeedOpticsPass(): ShaderPass {
  return new ShaderPass(SpeedOpticsShader);
}
