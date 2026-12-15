import type { F40Telemetry } from '../sim/f40Physics';

interface SampleBand {
  url: string;
  anchorRpm: number;
  bank: 'cabin' | 'exhaust';
  baseGain: number;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
}

/**
 * Calibrated flat-plane V8 firing frequency anchors (f = RPM / 15):
 * - r_7180.wav's actual pitch is ~237.5 Hz = 3,562 RPM (re-anchored accurately here).
 * - Above 3,562 RPM, the exterior exhaust bank crossfades into pitch-locked high-RPM
 *   F40 recordings shaped through an exterior exhaust EQ so both banks stay 100% in tune.
 * - Noisy/clipped g_6615.wav is omitted so the 5,500 -> 7,220 RPM sweep stays silky clean.
 */
const ENGINE_BAND_SPECS: Omit<SampleBand, 'buffer' | 'source' | 'gainNode'>[] = [
  // Cabin / intake / turbo whine bank from "F40 late night grocery run"
  { url: '/audio/f40/g_1290.wav', anchorRpm: 1350, bank: 'cabin', baseGain: 0.90 },
  { url: '/audio/f40/g_2020.wav', anchorRpm: 2070, bank: 'cabin', baseGain: 0.92 },
  { url: '/audio/f40/g_2535.wav', anchorRpm: 2520, bank: 'cabin', baseGain: 0.94 },
  { url: '/audio/f40/g_3150.wav', anchorRpm: 3150, bank: 'cabin', baseGain: 0.95 },
  { url: '/audio/f40/g_4100.wav', anchorRpm: 4088, bank: 'cabin', baseGain: 0.97 },
  { url: '/audio/f40/g_4760.wav', anchorRpm: 4830, bank: 'cabin', baseGain: 0.99 },
  { url: '/audio/f40/g_5500.wav', anchorRpm: 5500, bank: 'cabin', baseGain: 1.00 },
  { url: '/audio/f40/g_7170.wav', anchorRpm: 7220, bank: 'cabin', baseGain: 1.02 },
  { url: '/audio/f40/g_7750.wav', anchorRpm: 7800, bank: 'cabin', baseGain: 1.04 },

  // Deep uncompressed exterior exhaust bark + pitch-locked high-RPM scream
  { url: '/audio/f40/r_1985.wav', anchorRpm: 2025, bank: 'exhaust', baseGain: 1.06 },
  { url: '/audio/f40/r_2650.wav', anchorRpm: 2588, bank: 'exhaust', baseGain: 1.04 },
  { url: '/audio/f40/r_2960.wav', anchorRpm: 2925, bank: 'exhaust', baseGain: 1.02 },
  { url: '/audio/f40/r_7180.wav', anchorRpm: 3562, bank: 'exhaust', baseGain: 1.04 },
  { url: '/audio/f40/g_4100.wav', anchorRpm: 4088, bank: 'exhaust', baseGain: 0.78 },
  { url: '/audio/f40/g_4760.wav', anchorRpm: 4830, bank: 'exhaust', baseGain: 0.80 },
  { url: '/audio/f40/g_5500.wav', anchorRpm: 5500, bank: 'exhaust', baseGain: 0.82 },
  { url: '/audio/f40/g_7170.wav', anchorRpm: 7220, bank: 'exhaust', baseGain: 0.84 },
  { url: '/audio/f40/g_7750.wav', anchorRpm: 7800, bank: 'exhaust', baseGain: 0.86 },
];

/**
 * Eliminates audible loop clicks & phase dips by removing DC offset,
 * aligning the splice boundary to an integer number of engine firing cycles,
 * and applying an equal-power sin/cos seam crossfade.
 */
function makeSeamlessLoopBuffer(
  ctx: AudioContext,
  src: AudioBuffer,
  anchorRpm: number,
): AudioBuffer {
  const sr = src.sampleRate;
  const n = src.length;
  const raw = src.getChannelData(0);
  if (n < 1024) return src;

  let dc = 0;
  for (let i = 0; i < n; i++) dc += raw[i];
  dc /= n;

  const clean = new Float32Array(n);
  for (let i = 0; i < n; i++) clean[i] = raw[i] - dc;

  const fadeLen = Math.min(Math.floor(sr * 0.052), Math.floor(n * 0.14));
  const firingHz = Math.max(60, anchorRpm / 15);
  const periodSamples = Math.max(40, Math.round(sr / firingHz));
  const maxShift = Math.min(periodSamples * 2, Math.floor(n * 0.25));

  let bestShift = 0;
  let bestScore = -Infinity;
  for (let shift = 0; shift <= maxShift; shift++) {
    const endStart = n - fadeLen - shift;
    if (endStart <= fadeLen + 64) break;
    let dot = 0;
    let eA = 0;
    let eB = 0;
    for (let i = 0; i < fadeLen; i += 2) {
      const a = clean[i];
      const b = clean[endStart + i];
      dot += a * b;
      eA += a * a;
      eB += b * b;
    }
    const denom = Math.sqrt(eA * eB) || 1;
    const corr = dot / denom;
    if (corr > bestScore) {
      bestScore = corr;
      bestShift = shift;
    }
  }

  const outLen = n - fadeLen - bestShift;
  if (outLen <= fadeLen + 64) return src;

  const outBuf = ctx.createBuffer(1, outLen, sr);
  const out = outBuf.getChannelData(0);

  for (let i = 0; i < fadeLen; i++) {
    const t = i / fadeLen;
    const wIn = Math.sin(t * Math.PI * 0.5);
    const wOut = Math.cos(t * Math.PI * 0.5);
    out[i] = clean[i] * wIn + clean[outLen + i] * wOut;
  }
  for (let i = fadeLen; i < outLen; i++) {
    out[i] = clean[i];
  }

  return outBuf;
}

/**
 * Synthesizes a dry, tactile Ferrari open-gate aluminum shifter double-clack
 * (neutral notch release + solid gear-gate engagement) when the bundled file is silent.
 */
function createGatedShiftBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const durSec = 0.18;
  const len = Math.floor(sr * durSec);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);

  const hits = [
    { startSec: 0.004, amp: 0.28, decayMs: 14, freqs: [2240, 3580, 1420], thudHz: 210 },
    { startSec: 0.056, amp: 0.44, decayMs: 24, freqs: [1740, 2820, 4180], thudHz: 165 },
  ];

  for (const h of hits) {
    const startIdx = Math.floor(h.startSec * sr);
    const hitLen = Math.floor(0.08 * sr);
    for (let i = 0; i < hitLen && startIdx + i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t / (h.decayMs * 0.001));
      const thudEnv = Math.exp(-t / 0.011);
      const attack = Math.min(1, i / (sr * 0.0015));

      const metallic =
        0.52 * Math.sin(2 * Math.PI * h.freqs[0] * t) +
        0.32 * Math.sin(2 * Math.PI * h.freqs[1] * t) +
        0.16 * Math.sin(2 * Math.PI * h.freqs[2] * t);
      const clickNoise = (Math.random() * 2 - 1) * Math.exp(-t / 0.0035) * 0.45;
      const linkageThud = Math.sin(2 * Math.PI * h.thudHz * t) * thudEnv * 0.48;

      out[startIdx + i] += attack * h.amp * (metallic * env * 0.65 + clickNoise + linkageThud);
    }
  }

  // Ensure smooth zero boundaries
  const fadeEdge = Math.floor(sr * 0.003);
  for (let i = 0; i < fadeEdge; i++) {
    out[i] *= i / fadeEdge;
    out[len - 1 - i] *= i / fadeEdge;
  }
  return buf;
}

function bufferRms(buf: AudioBuffer): number {
  const data = buf.getChannelData(0);
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, data.length));
}

export class F40AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cabinBus: GainNode | null = null;
  private exhaustBus: GainNode | null = null;
  private cabinFilter: BiquadFilterNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private exhaustBarkEq: BiquadFilterNode | null = null;

  private bands: SampleBand[] = ENGINE_BAND_SPECS.map((s) => ({
    ...s,
    buffer: null,
    source: null,
    gainNode: null,
  }));

  private shiftGateBuf: AudioBuffer | null = null;
  private bovShiftBuf: AudioBuffer | null = null;
  private bovLiftBuf: AudioBuffer | null = null;
  private exhaustPopBuf: AudioBuffer | null = null;

  private tireNoiseGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private turboSpoolGain: GainNode | null = null;
  private turboSpoolFilter: BiquadFilterNode | null = null;
  private kerbGain: GainNode | null = null;
  private exhaustEchoWet: GainNode | null = null;

  private muted = false;
  private suspended = false;
  private initialized = false;
  private loadingPromise: Promise<void> | null = null;
  private startedLoops = false;

  private prevThrottle = 0;
  private prevBoost = 0;
  private lastGear = 1;
  private prevBackfire = 0;
  private lastBovTime = 0;
  private lastPopTime = 0;
  private lastBarrierAudioSec = 0;

  private applyMasterVolume(immediate = false) {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted || this.suspended ? 0 : 0.62;
    if (immediate) {
      this.masterGain.gain.value = target;
    } else {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  private async loadRawBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return await ctx.decodeAudioData(arr);
    } catch {
      return null;
    }
  }

  private startLoopNodes(ctx: AudioContext) {
    if (this.startedLoops || !this.cabinFilter || !this.exhaustFilter) return;
    this.startedLoops = true;

    for (let i = 0; i < this.bands.length; i++) {
      const band = this.bands[i];
      if (!band.buffer) continue;
      const src = ctx.createBufferSource();
      src.buffer = band.buffer;
      src.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(gain);
      gain.connect(band.bank === 'cabin' ? this.cabinFilter : this.exhaustFilter);

      // Spread start phases between cabin and exhaust instances so shared high-RPM buffers never phase-cancel
      const phaseSeed = (i * 0.37 + Math.random() * 0.25) % 0.85;
      src.start(0, phaseSeed * Math.max(0.05, band.buffer.duration));

      band.source = src;
      band.gainNode = gain;
    }
  }

  public async unlockAndStart() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted || this.suspended ? 0 : 0.62;

      // Soft broadcast compressor so layered V8 harmonics & turbo transients never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 10;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      // Cabin bus (warm filtered intake / mechanical timing gear / turbo whistle)
      const cabinFilter = ctx.createBiquadFilter();
      cabinFilter.type = 'lowpass';
      cabinFilter.frequency.value = 1800;
      cabinFilter.Q.value = 0.65;
      const cabinBus = ctx.createGain();
      cabinBus.gain.value = 0.85;
      cabinFilter.connect(cabinBus);
      cabinBus.connect(master);
      this.cabinFilter = cabinFilter;
      this.cabinBus = cabinBus;

      // Exterior exhaust bus with warm low-mid V8 exhaust bark resonance
      const exhaustFilter = ctx.createBiquadFilter();
      exhaustFilter.type = 'lowpass';
      exhaustFilter.frequency.value = 2400;
      exhaustFilter.Q.value = 0.72;
      const exhaustBarkEq = ctx.createBiquadFilter();
      exhaustBarkEq.type = 'peaking';
      exhaustBarkEq.frequency.value = 310;
      exhaustBarkEq.Q.value = 1.1;
      exhaustBarkEq.gain.value = 3.2;
      const exhaustBus = ctx.createGain();
      exhaustBus.gain.value = 0.85;
      exhaustFilter.connect(exhaustBarkEq);
      exhaustBarkEq.connect(exhaustBus);
      exhaustBus.connect(master);
      this.exhaustFilter = exhaustFilter;
      this.exhaustBarkEq = exhaustBarkEq;
      this.exhaustBus = exhaustBus;

      // Mountain cliff / concrete tunnel acoustic slap-back echo on exhaust
      const echoDelay = ctx.createDelay(0.25);
      echoDelay.delayTime.value = 0.048;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'bandpass';
      echoFilter.frequency.value = 680;
      echoFilter.Q.value = 0.85;
      const echoFb = ctx.createGain();
      echoFb.gain.value = 0.28;
      const echoWet = ctx.createGain();
      echoWet.gain.value = 0.14;
      exhaustBus.connect(echoDelay);
      echoDelay.connect(echoFilter);
      echoFilter.connect(echoFb);
      echoFb.connect(echoDelay);
      echoFilter.connect(echoWet);
      echoWet.connect(master);
      this.exhaustEchoWet = echoWet;

      // Subtle tire scrub, wind, twin-turbo spool & apex kerb rumble noise layers
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.06 * white) / 1.06;
        data[i] = lastOut * 2.4;
      }

      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 980;
      tireFilter.Q.value = 3.8;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();
      this.tireFilter = tireFilter;
      this.tireNoiseGain = tireGain;

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 420;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Twin-IHI turbocharger spool air-whistle layer (purely filtered airflow noise)
      const turboSrc = ctx.createBufferSource();
      turboSrc.buffer = noiseBuf;
      turboSrc.loop = true;
      const turboSpoolFilter = ctx.createBiquadFilter();
      turboSpoolFilter.type = 'bandpass';
      turboSpoolFilter.frequency.value = 3200;
      turboSpoolFilter.Q.value = 5.5;
      const turboSpoolGain = ctx.createGain();
      turboSpoolGain.gain.value = 0;
      turboSrc.connect(turboSpoolFilter);
      turboSpoolFilter.connect(turboSpoolGain);
      turboSpoolGain.connect(master);
      turboSrc.start(0, 0.7);
      this.turboSpoolFilter = turboSpoolFilter;
      this.turboSpoolGain = turboSpoolGain;

      // Apex rumble-kerb low-frequency tactile tire thrum
      const kerbSrc = ctx.createBufferSource();
      kerbSrc.buffer = noiseBuf;
      kerbSrc.loop = true;
      const kerbFilter = ctx.createBiquadFilter();
      kerbFilter.type = 'bandpass';
      kerbFilter.frequency.value = 135;
      kerbFilter.Q.value = 2.1;
      const kerbGain = ctx.createGain();
      kerbGain.gain.value = 0;
      kerbSrc.connect(kerbFilter);
      kerbFilter.connect(kerbGain);
      kerbGain.connect(master);
      kerbSrc.start(0, 1.1);
      this.kerbGain = kerbGain;

      this.initialized = true;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.applyMasterVolume();

    if (!this.loadingPromise) {
      const ctx = this.ctx;
      const rawCache = new Map<string, Promise<AudioBuffer | null>>();
      const getRaw = (url: string) => {
        let p = rawCache.get(url);
        if (!p) {
          p = this.loadRawBuffer(ctx, url);
          rawCache.set(url, p);
        }
        return p;
      };
      const loopCache = new Map<string, AudioBuffer>();

      this.loadingPromise = Promise.all([
        ...this.bands.map(async (b) => {
          const raw = await getRaw(b.url);
          if (!raw) return;
          const cacheKey = `${b.url}@${b.anchorRpm}`;
          let seamless = loopCache.get(cacheKey);
          if (!seamless) {
            seamless = makeSeamlessLoopBuffer(ctx, raw, b.anchorRpm);
            loopCache.set(cacheKey, seamless);
          }
          b.buffer = seamless;
        }),
        getRaw('/audio/f40/shift_gate.wav').then((b) => {
          this.shiftGateBuf = b && bufferRms(b) >= 0.005 ? b : createGatedShiftBuffer(ctx);
        }),
        getRaw('/audio/f40/bov_shift.wav').then((b) => {
          this.bovShiftBuf = b;
        }),
        getRaw('/audio/f40/bov_lift.wav').then((b) => {
          this.bovLiftBuf = b;
        }),
        getRaw('/audio/f40/exhaust_pop.wav').then((b) => {
          this.exhaustPopBuf = b;
        }),
      ]).then(() => {
        this.startLoopNodes(ctx);
      });
    }
    await this.loadingPromise;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMasterVolume();
  }

  public setEngineSuspended(suspended: boolean) {
    this.suspended = suspended;
    this.applyMasterVolume();
  }

  public resetTransientState(currentGear = 1) {
    this.lastGear = currentGear;
    this.prevThrottle = 0;
    this.prevBoost = -0.45;
    this.prevBackfire = 0;
  }

  private playOneShot(buffer: AudioBuffer | null, gainAmount: number, rate = 1.0, filterHz = 8000) {
    if (!this.ctx || !this.masterGain || !buffer || this.muted || this.suspended) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterHz;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmount, now + 0.003);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  private playBarrierImpact(intensity: number) {
    if (!this.ctx || !this.masterGain || this.muted || this.suspended) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBarrierAudioSec < 0.24) return;
    this.lastBarrierAudioSec = now;

    const vol = Math.min(0.62, 0.20 + intensity * 0.42);

    // Sub-bass chassis & Armco rail thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(vol * 0.9, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    // Filtered metallic Armco barrier scrape transient
    const noiseLen = Math.floor(this.ctx.sampleRate * 0.22);
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      lp = (lp + 0.28 * white) / 1.28;
      data[i] = lp * Math.exp(-i / (noiseLen * 0.42));
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(1250, now);
    noiseFilter.Q.value = 1.6;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(vol * 0.72, now + 0.005);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noiseSrc.start(now);
  }

  private updateBankWeights(bank: 'cabin' | 'exhaust', rpm: number, now: number, masterScale: number) {
    const subset = this.bands.filter((b) => b.bank === bank && b.gainNode && b.source);
    if (subset.length === 0) return;

    for (const b of subset) {
      const ratio = Math.min(1.36, Math.max(0.65, rpm / b.anchorRpm));
      b.source!.playbackRate.setTargetAtTime(ratio, now, 0.022);
    }

    if (rpm <= subset[0].anchorRpm) {
      for (let i = 0; i < subset.length; i++) {
        subset[i].gainNode!.gain.setTargetAtTime(
          i === 0 ? subset[i].baseGain * masterScale : 0,
          now,
          0.028,
        );
      }
      return;
    }

    const lastIdx = subset.length - 1;
    if (rpm >= subset[lastIdx].anchorRpm) {
      for (let i = 0; i < subset.length; i++) {
        subset[i].gainNode!.gain.setTargetAtTime(
          i === lastIdx ? subset[i].baseGain * masterScale : 0,
          now,
          0.028,
        );
      }
      return;
    }

    for (let i = 0; i < lastIdx; i++) {
      const a = subset[i];
      const b = subset[i + 1];
      if (rpm >= a.anchorRpm && rpm <= b.anchorRpm) {
        const t = (rpm - a.anchorRpm) / Math.max(1, b.anchorRpm - a.anchorRpm);
        const ga = Math.cos(t * Math.PI * 0.5) * a.baseGain * masterScale;
        const gb = Math.sin(t * Math.PI * 0.5) * b.baseGain * masterScale;
        for (let j = 0; j < subset.length; j++) {
          const g = j === i ? ga : j === i + 1 ? gb : 0;
          subset[j].gainNode!.gain.setTargetAtTime(g, now, 0.025);
        }
        return;
      }
    }
  }

  public update(t: F40Telemetry, isCockpitView = false) {
    if (!this.initialized || !this.ctx || !this.startedLoops) return;
    const now = this.ctx.currentTime;

    const rpmNorm = Math.min(1, Math.max(0, (t.rpm - 950) / (7800 - 950)));
    const load = t.throttle;
    const boostPos = Math.max(0, t.boostBar);

    // Rev-limiter ignition cut pulse using continuous audio clock (works even at standstill in Neutral)
    const limiterDip = t.revLimiterActive ? (Math.sin(now * 92) > 0 ? 0.25 : 1.0) : 1.0;

    // Perspective mix (both banks are now 100% pitch-locked from 950 to 7,850 RPM)
    const cabinScale = (isCockpitView ? 0.92 : 0.52) * (0.45 + load * 0.48 + rpmNorm * 0.14) * limiterDip;
    const exhaustScale = (isCockpitView ? 0.34 : 0.96) * (0.42 + load * 0.54 + boostPos * 0.16) * limiterDip;

    this.updateBankWeights('cabin', t.rpm, now, cabinScale);
    this.updateBankWeights('exhaust', t.rpm, now, exhaustScale);

    // Dynamic load tonal openness
    const cabinCut = (isCockpitView ? 1450 : 2100) + rpmNorm * 3200 + load * 2600 + boostPos * 1200;
    const exhaustCut = (isCockpitView ? 1050 : 2500) + rpmNorm * 3800 + load * 3000;
    this.cabinFilter?.frequency.setTargetAtTime(cabinCut, now, 0.035);
    this.exhaustFilter?.frequency.setTargetAtTime(exhaustCut, now, 0.035);

    this.cabinBus?.gain.setTargetAtTime(isCockpitView ? 0.95 : 0.62, now, 0.06);
    this.exhaustBus?.gain.setTargetAtTime(isCockpitView ? 0.46 : 0.98, now, 0.06);

    // Dynamic canyon wall / open highway acoustic reflection
    const canyonEcho = t.trackS < 3800 || t.trackS > 5650 ? 0.17 : 0.05;
    this.exhaustEchoWet?.gain.setTargetAtTime(isCockpitView ? canyonEcho * 0.55 : canyonEcho, now, 0.12);

    // Subtle twin-IHI turbocharger spool whistle when building positive boost
    const turboSpoolVol =
      boostPos > 0.04
        ? Math.min(0.055, Math.pow(boostPos / 1.1, 0.85) * (0.025 + load * 0.032)) * (isCockpitView ? 1.15 : 0.8)
        : 0;
    this.turboSpoolFilter?.frequency.setTargetAtTime(2550 + (boostPos / 1.1) * 2600 + rpmNorm * 450, now, 0.04);
    this.turboSpoolGain?.gain.setTargetAtTime(turboSpoolVol, now, 0.04);

    // Apex rumble kerb low-frequency chatter when riding painted turn kerbs
    const kerbVol =
      t.onKerb && t.speedKmh > 18
        ? Math.min(0.24, (t.speedKmh / 140) * 0.22) * (0.55 + 0.45 * Math.sin(now * 88))
        : 0;
    this.kerbGain?.gain.setTargetAtTime(kerbVol, now, 0.025);

    // Tire scrub / P Zero lateral slip noise
    const squeal = Math.max(0, t.slipRatio - 0.24) * Math.min(1, t.speedKmh / 55);
    this.tireFilter?.frequency.setTargetAtTime(920 + squeal * 480, now, 0.05);
    this.tireNoiseGain?.gain.setTargetAtTime(Math.min(0.14, squeal * 0.18), now, 0.05);

    // Subtle aerodynamic wind rush at triple-digit speeds
    const windLevel = Math.pow(Math.min(1, t.speedKmh / 315), 1.9) * (isCockpitView ? 0.08 : 0.11);
    this.windFilter?.frequency.setTargetAtTime(300 + t.speedKmh * 3.5, now, 0.06);
    this.windGain?.gain.setTargetAtTime(windLevel, now, 0.06);

    // Real F40 gated gearshift clack + twin-turbo wastegate flutter on boosted upshifts / lifts
    if (t.gear !== this.lastGear) {
      const isUpshift = t.gear > this.lastGear && t.gear > 0;
      const pitchJitter = (isUpshift ? 1.0 : 0.94) + (Math.random() - 0.5) * 0.06;
      this.playOneShot(this.shiftGateBuf, isCockpitView ? 0.52 : 0.30, pitchJitter, isCockpitView ? 5800 : 4200);

      if (isUpshift && (this.prevBoost > 0.10 || t.rpm > 4800) && now - this.lastBovTime > 0.22) {
        this.playOneShot(this.bovShiftBuf, isCockpitView ? 0.32 : 0.42, 0.96 + Math.random() * 0.08, 7200);
        this.lastBovTime = now;
      }
      this.lastGear = t.gear;
    } else if (
      now - this.lastBovTime > 0.34 &&
      this.prevThrottle > 0.55 &&
      t.throttle < 0.15 &&
      this.prevBoost > 0.25
    ) {
      this.playOneShot(this.bovLiftBuf, isCockpitView ? 0.28 : 0.36, 0.96 + Math.random() * 0.08, 7000);
      this.lastBovTime = now;
    }

    // Real F40 overrun exhaust crackle (independent cooldown from BOV so shifts actually pop!)
    if (t.backfirePulse > 0.80 && this.prevBackfire <= 0.80 && now - this.lastPopTime > 0.22) {
      this.playOneShot(this.exhaustPopBuf, isCockpitView ? 0.20 : 0.42, 0.94 + Math.random() * 0.12, 4200);
      this.lastPopTime = now;
    }

    // Metallic barrier impact on guardrail collision
    if (t.guardrailImpactPulse > 0.28) {
      this.playBarrierImpact(t.guardrailImpactPulse);
    }

    this.prevThrottle = t.throttle;
    this.prevBoost = t.boostBar;
    this.prevBackfire = t.backfirePulse;
  }

  public dispose() {
    for (const band of this.bands) {
      try {
        band.source?.stop();
      } catch {
        // ignore
      }
      band.source = null;
      band.gainNode = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
    this.startedLoops = false;
  }
}
