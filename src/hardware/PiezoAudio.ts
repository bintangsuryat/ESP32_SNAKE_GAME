/**
 * Virtual Passive Piezo Buzzer attached to ESP32 GPIO 27 (LEDC PWM / tone()).
 * Generates retro Nokia-style square/triangle piezo chirps via Web Audio API.
 */

export type PiezoPulseListener = (freqHz: number, durationMs: number) => void;

export class PiezoAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private listener: PiezoPulseListener | null = null;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPulseListener(listener: PiezoPulseListener | null): void {
    this.listener = listener;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private scheduleTone(freqHz: number, delaySec: number, durationSec: number, gainLevel = 0.06): void {
    this.listener?.(freqHz, Math.round((delaySec + durationSec) * 1000));
    if (this.muted || typeof window === 'undefined') return;

    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(freqHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  public playTick(): void {
    this.scheduleTone(1650, 0, 0.025, 0.045);
  }

  public playBack(): void {
    this.scheduleTone(980, 0, 0.04, 0.05);
    this.scheduleTone(720, 0.045, 0.055, 0.045);
  }

  public playLaunch(): void {
    this.scheduleTone(880, 0, 0.05, 0.055);
    this.scheduleTone(1174, 0.055, 0.055, 0.055);
    this.scheduleTone(1567, 0.11, 0.08, 0.06);
  }

  public playBoot(): void {
    this.scheduleTone(1046, 0, 0.045, 0.05);
    this.scheduleTone(1318, 0.055, 0.045, 0.05);
    this.scheduleTone(1567, 0.11, 0.075, 0.055);
  }

  public playEat(): void {
    this.scheduleTone(1480, 0, 0.035, 0.06);
    this.scheduleTone(2093, 0.038, 0.045, 0.06);
  }

  public playCrash(): void {
    this.scheduleTone(440, 0, 0.08, 0.07);
    this.scheduleTone(330, 0.085, 0.09, 0.07);
    this.scheduleTone(220, 0.18, 0.14, 0.07);
    this.scheduleTone(146, 0.33, 0.22, 0.065);
  }
}
