export type SfxCue =
  | 'card'
  | 'chip'
  | 'click'
  | 'win'
  | 'blackjack'
  | 'lose'
  | 'bust'
  | 'push'
  | 'transfer'
  | 'turn'
  | 'victory'
  | 'popup';

const MUSIC_KEY = 'pbj_music_enabled';
const SFX_KEY = 'pbj_sfx_enabled';

/**
 * Procedural Web Audio synthesizer: retro casino lounge BGM + crisp pixel SFX.
 * Zero external audio files so mobile loading is instant and never breaks.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIndex = 0;

  private musicEnabled: boolean;
  private sfxEnabled: boolean;

  constructor() {
    this.musicEnabled = localStorage.getItem(MUSIC_KEY) !== 'false';
    this.sfxEnabled = localStorage.getItem(SFX_KEY) !== 'false';
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  /** Must be called on first pointer/click interaction to satisfy mobile autoplay policies. */
  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.14 : 0;
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.34 : 0;
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    localStorage.setItem(MUSIC_KEY, String(enabled));
    this.unlock();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.14 : 0, this.ctx.currentTime, 0.06);
    }
    if (enabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    localStorage.setItem(SFX_KEY, String(enabled));
    this.unlock();
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.34 : 0, this.ctx.currentTime, 0.03);
    }
  }

  play(cue: SfxCue): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    switch (cue) {
      case 'click':
        this.tone(520, 0.045, 'square', 0.2, now);
        break;
      case 'card':
        this.noiseBurst(0.055, 2200, now, 0.25);
        this.tone(320, 0.04, 'triangle', 0.18, now, 180);
        break;
      case 'chip':
        this.tone(1850, 0.045, 'sine', 0.25, now);
        this.tone(2420, 0.05, 'triangle', 0.18, now + 0.03);
        break;
      case 'turn':
        this.tone(660, 0.07, 'triangle', 0.26, now);
        this.tone(880, 0.09, 'triangle', 0.24, now + 0.08);
        break;
      case 'popup':
        this.tone(740, 0.07, 'sine', 0.28, now);
        this.tone(987.77, 0.11, 'sine', 0.25, now + 0.07);
        break;
      case 'transfer':
        // Classic crisp pixel coin jingle (B5 -> E6)
        this.tone(987.77, 0.07, 'square', 0.22, now);
        this.tone(1318.51, 0.18, 'square', 0.24, now + 0.075);
        break;
      case 'push':
        this.tone(440, 0.08, 'triangle', 0.22, now);
        this.tone(440, 0.09, 'triangle', 0.18, now + 0.11);
        break;
      case 'win':
        this.tone(523.25, 0.09, 'square', 0.22, now);
        this.tone(659.25, 0.09, 'square', 0.22, now + 0.09);
        this.tone(783.99, 0.12, 'square', 0.24, now + 0.18);
        this.tone(1046.5, 0.22, 'triangle', 0.3, now + 0.28);
        break;
      case 'blackjack':
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
          this.tone(freq, i === 4 ? 0.32 : 0.085, 'square', 0.22, now + i * 0.075);
          this.tone(freq * 0.5, 0.12, 'triangle', 0.18, now + i * 0.075);
        });
        break;
      case 'lose':
        this.tone(330, 0.14, 'sawtooth', 0.18, now, 290);
        this.tone(261.63, 0.24, 'sawtooth', 0.2, now + 0.15, 196);
        break;
      case 'bust':
        this.noiseBurst(0.12, 480, now, 0.3);
        this.tone(210, 0.22, 'sawtooth', 0.24, now, 95);
        break;
      case 'victory': {
        const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
        const times = [0, 0.1, 0.2, 0.32, 0.48, 0.58, 0.72];
        melody.forEach((f, idx) => {
          this.tone(f, idx === melody.length - 1 ? 0.45 : 0.11, 'square', 0.22, now + times[idx]);
          this.tone(f * 0.5, 0.16, 'triangle', 0.2, now + times[idx]);
        });
        break;
      }
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || !this.musicEnabled) return;

    // Chill retro jazz casino lounge loop (Cmaj7 -> Am7 -> Dm7 -> G13)
    const chords: number[][] = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [246.94, 293.66, 349.23, 440.0] // G9 voicing
    ];
    const bassLine = [
      130.81, 164.81, 196.0, 164.81,
      110.0, 130.81, 164.81, 146.83,
      146.83, 174.61, 220.0, 174.61,
      196.0, 164.81, 146.83, 123.47
    ];
    const leadPattern = [
      659.25, 0, 783.99, 659.25,
      523.25, 0, 659.25, 587.33,
      587.33, 659.25, 698.46, 0,
      659.25, 587.33, 493.88, 0
    ];

    const stepMs = 340; // ~88 BPM eighth-note lounge groove
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || !this.musicGain || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.stepIndex % 16;
      const bar = Math.floor(step / 4);

      // Soft walking bass on every step
      this.musicNote(bassLine[step], 0.28, 'triangle', 0.32, now);

      // Warm electric-piano pad stab on beats 0 and 2 of each bar
      if (step % 2 === 0) {
        for (const freq of chords[bar]) {
          this.musicNote(freq, 0.52, 'sine', 0.11, now);
        }
      }

      // Playful lounge lead pluck
      const lead = leadPattern[step];
      if (lead > 0) {
        this.musicNote(lead, 0.22, 'triangle', 0.14, now);
      }

      // Subtle brushed hi-hat tick
      if (step % 2 === 1) {
        this.musicHat(now, 0.045);
      }

      this.stepIndex += 1;
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private musicNote(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private musicHat(startTime: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.025);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.025);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(startTime);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number,
    slideToFreq?: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    duration: number,
    cutoffHz: number,
    startTime: number,
    volume: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(startTime);
  }
}

export const soundEngine = new SoundEngine();
