import { useGameStore } from '../../store/useGameStore';

class AudioManagerClass {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private lowPass: BiquadFilterNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private driftNoiseGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private musicInterval: number | null = null;

  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const lowPass = ctx.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = 18000;
      lowPass.connect(ctx.destination);
      this.lowPass = lowPass;

      const master = ctx.createGain();
      master.connect(lowPass);
      this.masterGain = master;

      const sfx = ctx.createGain();
      sfx.connect(master);
      this.sfxGain = sfx;

      const ambient = ctx.createGain();
      ambient.connect(master);
      this.ambientGain = ambient;

      // Engine harmonic synth
      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.connect(engGain);
      engGain.connect(sfx);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 65;
      osc1.connect(engFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 130;
      osc2.connect(engFilter);
      osc2.start();

      this.engineOsc = osc1;
      this.engineSubOsc = osc2;
      this.engineGain = engGain;

      // Reusable white noise buffer for rain & tire drift
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      // Rain / city ambience bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1200;
      rainFilter.Q.value = 0.45;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.08;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(ambient);
      rainSrc.start();
      this.rainGain = rainGain;

      // Tire drift screech channel
      const driftSrc = ctx.createBufferSource();
      driftSrc.buffer = noiseBuf;
      driftSrc.loop = true;
      const driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1650;
      driftFilter.Q.value = 3.2;
      const driftGain = ctx.createGain();
      driftGain.gain.value = 0;
      driftSrc.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(sfx);
      driftSrc.start();
      this.driftNoiseGain = driftGain;

      // Police siren oscillator
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'sine';
      sirenOsc.frequency.value = 620;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(sfx);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      // Subtle atmospheric Tokyo city-pop pentatonic pad pulse!
      const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      let step = 0;
      this.musicInterval = window.setInterval(() => {
        const s = useGameStore.getState();
        if (s.phase !== 'playing' || s.settings.musicVolume <= 0.02 || !this.ctx || !this.ambientGain) return;
        const now = this.ctx.currentTime;
        const padOsc = this.ctx.createOscillator();
        const padGain = this.ctx.createGain();
        padOsc.type = 'sine';
        padOsc.frequency.value = notes[step % notes.length] * (step % 8 < 4 ? 0.5 : 1);
        padGain.gain.setValueAtTime(0, now);
        padGain.gain.linearRampToValueAtTime(0.03 * s.settings.musicVolume, now + 0.35);
        padGain.gain.exponentialRampToValueAtTime(0.0005, now + 2.4);
        padOsc.connect(padGain);
        padGain.connect(this.ambientGain);
        padOsc.start(now);
        padOsc.stop(now + 2.5);
        step += Math.random() > 0.4 ? 1 : 2;
      }, 2100);

      this.unlocked = true;
      this.syncVolumes();
      useGameStore.getState().setAudioUnlocked(true);
    } catch {
      // Audio unavailable
    }
  }

  syncVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain) return;
    const { masterVolume, sfxVolume, ambientVolume } = useGameStore.getState().settings;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(masterVolume, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(sfxVolume, now, 0.08);
    this.ambientGain.gain.setTargetAtTime(ambientVolume, now, 0.08);
  }

  setUnderwaterFilter(underwater: boolean): void {
    if (!this.ctx || !this.lowPass) return;
    this.lowPass.frequency.setTargetAtTime(underwater ? 420 : 18000, this.ctx.currentTime, 0.14);
  }

  updateRainAmbience(weather: string): void {
    if (!this.ctx || !this.rainGain) return;
    const target = weather === 'heavy_rain' ? 0.24 : weather === 'rain' ? 0.13 : 0.025;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  updateEngine(speedKmh: number, throttle: number, isDrifting: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.driftNoiseGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      this.driftNoiseGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const baseFreq = 52 + (speedKmh % 48) * 1.9 + Math.abs(throttle) * 28;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.05 + Math.abs(throttle) * 0.06, now, 0.08);
    this.driftNoiseGain.gain.setTargetAtTime(isDrifting ? 0.085 : 0, now, 0.05);
  }

  updateSiren(active: boolean, phaseSec: number, proximityFactor = 0.6): void {
    if (!this.ctx || !this.sirenOsc || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }
    const freq = 580 + Math.sin(phaseSec * 4.5) * 190;
    this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.sirenGain.gain.setTargetAtTime(0.035 * Math.max(0.1, Math.min(1, proximityFactor)), now, 0.12);
  }

  playHorn(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [392, 493.88].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  playFootstep(inWater: boolean, volume = 0.25): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = inWater ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(inWater ? 240 + Math.random() * 140 : 110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(inWater ? 90 : 48, now + (inWater ? 0.18 : 0.07));
    gain.gain.setValueAtTime(volume * 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (inWater ? 0.2 : 0.08));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playImpact(intensity = 0.6): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    gain.gain.setValueAtTime(0.18 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playChime(kind: 'coin' | 'mission' | 'ui' = 'ui'): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const seq =
      kind === 'mission'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'coin'
          ? [880, 1174.66]
          : [587.33];
    seq.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + idx * 0.075;
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  dispose(): void {
    if (this.musicInterval) window.clearInterval(this.musicInterval);
  }
}

export const audioManager = new AudioManagerClass();
