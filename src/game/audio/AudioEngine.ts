import { CarSpec } from '../types';

/**
 * 100% Procedural Web Audio API Racing Synthesizer (zero external audio files!):
 *  - Multi-harmonic engine note tailored per car (I6 Twin-Turbo, High-Rev Rotary, Exotic V10)
 *  - Turbo spool whistle + Blow-Off Valve ("tsu-tsu!") flutter
 *  - Exhaust shift crackle/pop + Nitro surge jet
 *  - Dry tire screech / wet asphalt hiss scaled to slip ratio & wetness
 *  - Rain ambience + distant storm thunder
 *  - Collision impact crunch, checkpoint chime, countdown beeps & Japanese horn
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private noiseBuffer: AudioBuffer | null = null;

  public start() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      const ctx = this.ctx;

      // Master bus with gentle limiter
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.ratio.value = 4;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(comp);
      comp.connect(ctx.destination);

      // Shared white/pink noise buffer
      const bufLen = ctx.sampleRate * 2;
      this.noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.92 * b0 + w * 0.14;
        data[i] = Math.max(-1, Math.min(1, b0 * 2.2));
      }

      // Engine harmonic synth stack
      this.engFilter = ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 420;
      this.engFilter.Q.value = 2.4;

      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0.08;

      this.engOsc1 = ctx.createOscillator();
      this.engOsc2 = ctx.createOscillator();
      this.engSub = ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc2.type = 'triangle';
      this.engSub.type = 'sine';

      const g1 = ctx.createGain(); g1.gain.value = 0.45;
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      const gs = ctx.createGain(); gs.gain.value = 0.40;
      this.engOsc1.connect(g1).connect(this.engFilter);
      this.engOsc2.connect(g2).connect(this.engFilter);
      this.engSub.connect(gs).connect(this.engFilter);
      this.engFilter.connect(this.engGain).connect(this.master);

      this.engOsc1.start();
      this.engOsc2.start();
      this.engSub.start();

      // Turbo whistle
      this.turboOsc = ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain).connect(this.master);
      this.turboOsc.start();

      // Tire screech / wet road spray loop
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuffer;
      tireSrc.loop = true;
      this.tireFilter = ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1400;
      this.tireFilter.Q.value = 3.5;
      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter).connect(this.tireGain).connect(this.master);
      tireSrc.start();

      // Rain ambience loop
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 950;
      rainFilter.Q.value = 0.6;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0.08;
      rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);
      rainSrc.start();

      // Nitro jet surge loop
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const nF = ctx.createBiquadFilter();
      nF.type = 'highpass';
      nF.frequency.value = 600;
      this.nitroGain = ctx.createGain();
      this.nitroGain.gain.value = 0;
      nSrc.connect(nF).connect(this.nitroGain).connect(this.master);
      nSrc.start();

      this.started = true;
    } catch {
      // Ignore if audio unavailable
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted() {
    return this.muted;
  }

  public update(
    spec: CarSpec,
    rpm: number,
    throttle: number,
    turboBoost: number,
    slipRatio: number,
    wetness: number,
    rainIntensity: number,
    nitroActive: boolean,
    speedKmh: number
  ) {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const normRpm = rpm / spec.redlineRpm;

    // Distinct harmonic character per engine archetype!
    const baseHz =
      spec.engineType === 'rotary' ? 68 + normRpm * 245 :
      spec.engineType === 'v10_na' ? 76 + normRpm * 270 :
      54 + normRpm * 165;

    const mult2 = spec.engineType === 'rotary' ? 2.0 : (spec.engineType === 'v10_na' ? 2.5 : 1.5);
    this.engOsc1?.frequency.setTargetAtTime(baseHz, t, 0.03);
    this.engOsc2?.frequency.setTargetAtTime(baseHz * mult2, t, 0.03);
    this.engSub?.frequency.setTargetAtTime(baseHz * 0.5, t, 0.03);

    this.engFilter?.frequency.setTargetAtTime(280 + normRpm * 1600 + throttle * 950, t, 0.04);
    this.engGain?.gain.setTargetAtTime(0.08 + throttle * 0.14 + normRpm * 0.09, t, 0.04);

    // Turbo spool whine
    const hasTurbo = spec.engineType === 'twinturbo_i6' || spec.engineType === 'rotary';
    this.turboOsc?.frequency.setTargetAtTime(1600 + turboBoost * 3400, t, 0.06);
    this.turboGain?.gain.setTargetAtTime(hasTurbo ? turboBoost * 0.032 : 0, t, 0.06);

    // Tire screech (dry high-Q) vs wet hiss (wide bandpass)
    const screechAmt = Math.max(0, Math.min(1, (slipRatio - 0.18) * 1.15)) * Math.min(1, speedKmh / 45);
    this.tireFilter?.frequency.setTargetAtTime(wetness > 0.55 ? 2100 : 1380, t, 0.08);
    this.tireFilter!.Q.value = wetness > 0.55 ? 0.9 : 5.2;
    this.tireGain?.gain.setTargetAtTime(screechAmt * 0.22 + (wetness * Math.min(1, speedKmh / 140) * 0.06), t, 0.05);

    // Rain ambience
    this.rainGain?.gain.setTargetAtTime(rainIntensity * 0.18, t, 0.15);

    // Nitro jet
    this.nitroGain?.gain.setTargetAtTime(nitroActive ? 0.18 : 0, t, 0.05);
  }

  public playBovFlutter() {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2600 - i * 320;
      f.Q.value = 6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0, t + i * 0.07);
      g.gain.linearRampToValueAtTime(0.08 - i * 0.02, t + i * 0.07 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.065);
      s.connect(f).connect(g).connect(this.master);
      s.start(t + i * 0.07);
      s.stop(t + i * 0.07 + 0.07);
    }
  }

  public playShiftPop() {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 480;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 0.12);
  }

  public playCollision(intensity: number) {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const amp = Math.min(0.45, 0.08 + intensity * 0.018);
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 620;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 0.24);
  }

  public playChime(freq = 660, duration = 0.16) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.02);
  }

  public playThunder() {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 2.5);
  }

  public playHorn() {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    for (const freq of [415, 523]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.36);
    }
  }

  public dispose() {
    this.ctx?.close().catch(() => {});
  }
}
