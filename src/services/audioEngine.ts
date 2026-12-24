import { FadeInSeconds, ToneId } from '../types/alarm';

class AlarmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private activeTone: ToneId | null = null;
  private isPreviewMode = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Browsers may block until a user gesture occurs
      });
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Safe no-op
    }
  }

  public start(toneId: ToneId, fadeInSeconds: FadeInSeconds, preview = false): void {
    this.stop();

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.activeTone = toneId;
    this.isPreviewMode = preview;

    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    this.masterGain = gain;

    const now = ctx.currentTime;
    const targetVolume = preview ? 0.55 : 0.78;
    const effectiveFade = preview ? Math.min(fadeInSeconds, 2.5) : fadeInSeconds;

    if (effectiveFade > 0) {
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(targetVolume, now + effectiveFade);
    } else {
      gain.gain.setValueAtTime(targetVolume, now);
    }

    const cycleMs = this.playPattern(ctx, gain, toneId);
    this.loopTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.activeTone !== toneId) return;
      this.playPattern(this.ctx, this.masterGain, toneId);
    }, cycleMs);
  }

  public stop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.masterGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
      } catch {
        // Ignore teardown issues
      }
      const oldGain = this.masterGain;
      window.setTimeout(() => {
        try {
          oldGain.disconnect();
        } catch {
          // Already disconnected
        }
      }, 120);
      this.masterGain = null;
    }
    this.activeTone = null;
    this.isPreviewMode = false;
  }

  public getIsPreviewing(): boolean {
    return this.isPreviewMode && this.activeTone !== null;
  }

  private playNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ): void {
    const startTime = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(peakGain, startTime + Math.min(0.04, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playPattern(ctx: AudioContext, dest: AudioNode, toneId: ToneId): number {
    switch (toneId) {
      case 'dawn-chime': {
        // Soft rising harmonic bell chord (C5 - E5 - G5 - B5)
        this.playNote(ctx, dest, 523.25, 0.0, 1.4, 'sine', 0.34);
        this.playNote(ctx, dest, 659.25, 0.28, 1.3, 'sine', 0.28);
        this.playNote(ctx, dest, 783.99, 0.56, 1.4, 'triangle', 0.22);
        this.playNote(ctx, dest, 987.77, 0.9, 1.5, 'sine', 0.16);
        return 3200;
      }
      case 'soft-pulse': {
        // Calm bedside ambient harmonic pulse
        this.playNote(ctx, dest, 261.63, 0.0, 1.8, 'sine', 0.38);
        this.playNote(ctx, dest, 392.0, 0.0, 1.8, 'sine', 0.22);
        this.playNote(ctx, dest, 329.63, 1.0, 1.2, 'sine', 0.18);
        return 2600;
      }
      case 'warm-marimba': {
        // Wooden rounded arpeggio
        const freqs = [392.0, 493.88, 587.33, 493.88, 659.25];
        freqs.forEach((f, idx) => {
          this.playNote(ctx, dest, f, idx * 0.22, 0.45, 'triangle', 0.32);
        });
        return 2400;
      }
      case 'classic-beep': {
        // Classic digital 4-beep alarm clock cadence
        for (let i = 0; i < 4; i += 1) {
          this.playNote(ctx, dest, 1046.5, i * 0.18, 0.11, 'square', 0.18);
        }
        return 1450;
      }
      case 'twin-bell': {
        // Bright metallic rapid bell oscillation
        for (let i = 0; i < 8; i += 1) {
          const f = i % 2 === 0 ? 1318.5 : 1760.0;
          this.playNote(ctx, dest, f, i * 0.085, 0.14, 'triangle', 0.28);
        }
        return 1550;
      }
      case 'radar-alarm': {
        // Sharp modern radar signal
        this.playNote(ctx, dest, 880, 0.0, 0.12, 'sawtooth', 0.16);
        this.playNote(ctx, dest, 1174.66, 0.14, 0.12, 'sawtooth', 0.15);
        this.playNote(ctx, dest, 880, 0.28, 0.12, 'sawtooth', 0.16);
        this.playNote(ctx, dest, 1174.66, 0.42, 0.18, 'sawtooth', 0.15);
        return 1350;
      }
    }
  }
}

export const audioEngine = new AlarmAudioEngine();
