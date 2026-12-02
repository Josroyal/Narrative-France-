import type { SfxCue } from './types';

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export interface SfxPlayOptions {
  combo?: number;
}

/**
 * Pure Web Audio API 8-Bit Chiptune & Mechanical Arcade Sound Engine for Vigie Switchboard.
 * Restores and enriches the authentic square/triangle/sawtooth/noise retro bleeps
 * and tactile foley from vigie_switchboard.html with zero external audio files.
 */
class SwitchboardAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay resume errors prior to first user gesture.
      });
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.06,
    delay = 0,
    endFreq?: number,
  ): void {
    const c = this.getContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private noise(dur = 0.06, vol = 0.08, delay = 0): void {
    const c = this.getContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(next: boolean): boolean {
    this.enabled = next;
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.keyClick();
    }
    return this.enabled;
  }

  play(cue: SfxCue, opts?: SfxPlayOptions): void {
    switch (cue) {
      case 'keyClick':
        this.keyClick();
        break;
      case 'switchOn':
        this.switchFlip(true);
        break;
      case 'switchOff':
        this.switchFlip(false);
        break;
      case 'teleprinter':
        this.teleprinter();
        break;
      case 'paperToss':
        this.paperToss();
        break;
      case 'plotterDraw':
        this.plotterDraw();
        break;
      case 'pinThunk':
        this.pinThunk();
        break;
      case 'markerSwipe':
        this.markerSwipe();
        break;
      case 'stampThunk':
        this.stampThunk();
        break;
      case 'scissorsSnip':
        this.scissorsSnip();
        break;
      case 'electricZap':
        this.electricZap();
        break;
      case 'shieldThud':
        this.shieldThud();
        break;
      case 'comboChime':
        this.comboChime(opts?.combo ?? 1);
        break;
      case 'bullseye':
        this.bullseye();
        break;
      case 'fuseBlow':
        this.fuseBlow();
        break;
      case 'victoryFanfare':
        this.victoryFanfare();
        break;
      case 'pinDrop':
        this.pinDrop();
        break;
    }
  }

  /** Punchy 8-bit mechanical arcade keycap click. */
  keyClick(): void {
    this.tone(540, 0.03, 'square', 0.04);
    this.noise(0.012, 0.035, 0);
  }

  /** Physical switchboard toggle flip (up vs down arcade chirp). */
  switchFlip(isOn: boolean): void {
    this.tone(isOn ? 620 : 340, 0.04, 'triangle', 0.06, 0);
    this.tone(isOn ? 880 : 240, 0.038, 'square', 0.045, 0.03);
  }

  /** Stepped teleprinter ratchet & paper feed bursts. */
  teleprinter(): void {
    this.noise(0.035, 0.065, 0);
    this.tone(260, 0.03, 'triangle', 0.055, 0.04);
    this.noise(0.035, 0.06, 0.08);
    this.tone(310, 0.03, 'triangle', 0.055, 0.12);
    this.noise(0.035, 0.055, 0.17);
  }

  /** Paper slip toss-out whoosh. */
  paperToss(): void {
    this.noise(0.1, 0.075, 0);
    this.tone(320, 0.07, 'sine', 0.045, 0);
    this.tone(180, 0.08, 'sine', 0.035, 0.05);
  }

  /** Retro stepped plotter drawing wire onto the 2D Case Board. */
  plotterDraw(): void {
    for (let i = 0; i < 6; i++) {
      this.tone(300 + i * 48, 0.04, 'square', 0.032, 0.3 + i * 0.13);
      this.tone(150 + i * 24, 0.03, 'triangle', 0.03, 0.3 + i * 0.13);
    }
  }

  /** Heavy 8-bit thumbtack / push-pin slam onto Case Board. */
  pinThunk(): void {
    this.tone(175, 0.08, 'triangle', 0.11, 0, 82);
    this.tone(92, 0.1, 'sawtooth', 0.085, 0.02, 54);
    this.noise(0.045, 0.08, 0);
  }

  /** Bright 8-bit highlighter marker swipe. */
  markerSwipe(): void {
    this.tone(760, 0.045, 'triangle', 0.065, 0);
    this.tone(1080, 0.045, 'square', 0.045, 0.03);
  }

  /** Heavy Papers-Please rubber stamp thud onto archival paper. */
  stampThunk(): void {
    this.noise(0.022, 0.085, 0);
    this.tone(148, 0.085, 'sawtooth', 0.095, 0.01, 58);
    this.tone(76, 0.13, 'triangle', 0.125, 0.02, 42);
    this.noise(0.06, 0.09, 0.015);
  }

  /** Crisp 8-bit mechanical shredder teeth rattle for UNRELATED shred-out. */
  shredderBuzz(): void {
    for (let i = 0; i < 5; i++) {
      this.noise(0.032, 0.065, i * 0.048);
      this.tone(185 + (i % 2) * 55, 0.035, 'sawtooth', 0.045, i * 0.048, 120);
    }
  }

  /** Crisp 8-bit steel scissors snip for UNRELATED noise cut. */
  scissorsSnip(): void {
    this.tone(1260, 0.035, 'square', 0.06, 0);
    this.noise(0.048, 0.085, 0.03);
    this.tone(920, 0.042, 'square', 0.055, 0.06);
  }

  /** Arcade electric signal zap for SAME STORY wire lock. */
  electricZap(): void {
    this.tone(880, 0.04, 'sawtooth', 0.055, 0, 1120);
    this.tone(1320, 0.065, 'square', 0.055, 0.03);
  }

  /** Chunky retro shield bounce for CALLS IT OUT debunk. */
  shieldThud(): void {
    this.tone(190, 0.09, 'triangle', 0.095, 0);
    this.tone(285, 0.075, 'square', 0.05, 0.04);
  }

  /** Subtle pitch-rising 8-bit blip for cascading Clarity LED segments. */
  ledTick(stepIndex: number): void {
    const clamped = Math.max(0, Math.min(10, stepIndex));
    const freq = 520 + clamped * 58;
    this.tone(freq, 0.028, 'square', 0.024, 0, freq * 1.06);
  }

  /**
   * Escalating 8-bit square-wave combo arpeggio stepping up in musical
   * semitone/fifth intervals as combo heat climbs x1 -> x5.
   */
  playCombo(combo: number): void {
    const tier = Math.min(Math.max(Math.round(combo), 1), 5);
    // Musical pitch ladder: C5 -> D5 -> E5 (Overclock) -> G5 -> A5 (Overdrive)
    const rootFreqs = [523.25, 587.33, 659.25, 783.99, 880.0];
    const root = rootFreqs[tier - 1];
    // Major third + perfect fifth + octave shimmer at higher heat
    this.tone(root, 0.075, 'square', 0.052, 0.06);
    this.tone(root * 1.25, 0.085, 'square', 0.055, 0.125);
    if (tier >= 3) {
      // Amber Overclock adds the bright fifth
      this.tone(root * 1.5, 0.1, 'square', 0.056, 0.19);
    }
    if (tier >= 4) {
      // Signal Lock Overdrive adds octave sparkle
      this.tone(root * 2.0, 0.13, 'triangle', 0.058, 0.255);
    }
    if (tier >= 5) {
      // Max x5 shimmer accent
      this.tone(root * 2.0, 0.15, 'square', 0.045, 0.265);
    }
  }

  /** Backwards-compatible alias for playCombo(combo). */
  comboChime(combo: number): void {
    this.playCombo(combo);
  }

  /** Iconic 4-note 8-bit chiptune arpeggio for #1 Bull's-Eye twisted word hit! */
  bullseye(): void {
    this.tone(784, 0.07, 'square', 0.06, 0.12);
    this.tone(1046, 0.07, 'square', 0.06, 0.19);
    this.tone(1318, 0.08, 'square', 0.065, 0.26);
    this.tone(1568, 0.17, 'square', 0.07, 0.33);
  }

  /** Dramatic retro fuse blow glass-pop + static + descending sawtooth crunch. */
  fuseBlow(): void {
    // Crisp pixel glass pop transient
    this.tone(1680, 0.025, 'square', 0.07, 0, 480);
    this.noise(0.18, 0.12, 0.01);
    this.tone(220, 0.12, 'sawtooth', 0.085, 0.025);
    this.tone(140, 0.16, 'sawtooth', 0.085, 0.12);
    this.tone(88, 0.2, 'sawtooth', 0.075, 0.24);
  }

  /** Classic 8-bit rank victory fanfare on shift completion! */
  victoryFanfare(): void {
    [523, 659, 784, 1046, 1318].forEach((n, i) => {
      this.tone(n, i === 4 ? 0.24 : 0.13, 'square', 0.06, i * 0.085);
    });
  }

  /** Retro bell-curve marker pin pop! */
  pinDrop(): void {
    this.tone(988, 0.07, 'triangle', 0.065, 0);
    this.tone(1480, 0.16, 'square', 0.055, 0.07);
  }
}

export const SoundFX = new SwitchboardAudioEngine();
