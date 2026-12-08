/** Procedural Web Audio SFX & gentle Mediterranean title ambience (no external files). */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private xpCombo = 0;
  private xpComboTimer = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  update(dt: number): void {
    if (this.xpComboTimer > 0) {
      this.xpComboTimer -= dt;
      if (this.xpComboTimer <= 0) {
        this.xpCombo = 0;
      }
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMenuClick(): void {
    this.unlock();
    this.playTone(540, 720, 0.07, 'triangle', 0.09);
  }

  playZoomStart(): void {
    this.unlock();
    // Warm Mediterranean triad + swoop
    this.playTone(293.66, 293.66, 0.45, 'triangle', 0.08, 0.0);
    this.playTone(369.99, 369.99, 0.45, 'triangle', 0.07, 0.07);
    this.playTone(440.0, 440.0, 0.55, 'triangle', 0.08, 0.14);
    this.playTone(587.33, 880.0, 0.5, 'sine', 0.06, 0.25);
  }

  playBrushOff(): void {
    this.playTone(380, 170, 0.09, 'sine', 0.05);
  }

  playCoinToss(): void {
    this.playTone(1350, 1950, 0.08, 'sine', 0.06);
    this.playTone(2100, 2400, 0.07, 'triangle', 0.04, 0.02);
  }

  playBackpackSwing(): void {
    this.playTone(190, 85, 0.13, 'triangle', 0.08);
  }

  playKinnieSpray(): void {
    this.playTone(620, 960, 0.08, 'sawtooth', 0.03);
  }

  playNoisePulse(): void {
    this.playTone(110, 58, 0.22, 'sine', 0.11);
    this.playTone(220, 110, 0.18, 'triangle', 0.05);
  }

  playDash(): void {
    this.playTone(320, 760, 0.14, 'triangle', 0.08);
  }

  playActiveSkill(): void {
    this.playTone(440, 880, 0.15, 'triangle', 0.09);
    this.playTone(660, 990, 0.16, 'sine', 0.07, 0.05);
  }

  playHitEnemy(): void {
    this.playTone(260, 130, 0.06, 'square', 0.035);
  }

  playPlayerHit(): void {
    this.playTone(165, 68, 0.2, 'sawtooth', 0.11);
  }

  playPickupXp(): void {
    const pitch = 580 + Math.min(this.xpCombo, 10) * 45;
    this.xpCombo++;
    this.xpComboTimer = 0.6;
    this.playTone(pitch, pitch * 1.18, 0.07, 'sine', 0.055);
  }

  playPickupEuro(): void {
    this.playTone(1180, 1560, 0.09, 'sine', 0.07);
    this.playTone(1560, 1980, 0.11, 'sine', 0.06, 0.04);
  }

  playHeal(): void {
    this.playTone(440, 554, 0.12, 'triangle', 0.07);
    this.playTone(554, 659, 0.15, 'triangle', 0.07, 0.08);
  }

  playLevelUp(): void {
    this.playTone(440, 440, 0.12, 'triangle', 0.09, 0);
    this.playTone(554.37, 554.37, 0.12, 'triangle', 0.09, 0.09);
    this.playTone(659.25, 659.25, 0.15, 'triangle', 0.09, 0.18);
    this.playTone(880, 880, 0.28, 'triangle', 0.1, 0.27);
  }

  playBossHorn(): void {
    this.playTone(130, 118, 0.42, 'sawtooth', 0.1, 0);
    this.playTone(175, 165, 0.45, 'sawtooth', 0.08, 0.08);
  }

  playBusArrival(): void {
    // Classic Tallinja dual-tone horn + chime
    this.playTone(392, 392, 0.18, 'sawtooth', 0.07, 0);
    this.playTone(493.88, 493.88, 0.24, 'sawtooth', 0.07, 0.04);
    this.playTone(587.33, 587.33, 0.35, 'triangle', 0.09, 0.24);
  }

  playBeggarMutter(): void {
    const base = 180 + Math.random() * 140;
    this.playTone(base, base * 1.15, 0.08, 'triangle', 0.03);
  }

  private playNoiseBurst(
    duration: number,
    volume: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    delay = 0,
    q = 1.0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Neighing horses & rhythmic galloping hoofbeats for the Karozzin Stampede. */
  playHorseNeigh(): void {
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'triangle';

    // Iconic horse whinny pitch contour
    oscA.frequency.setValueAtTime(520, now);
    oscA.frequency.linearRampToValueAtTime(980, now + 0.14);
    oscA.frequency.linearRampToValueAtTime(760, now + 0.45);
    oscA.frequency.exponentialRampToValueAtTime(360, now + 0.88);

    oscB.frequency.setValueAtTime(780, now);
    oscB.frequency.linearRampToValueAtTime(1420, now + 0.14);
    oscB.frequency.linearRampToValueAtTime(1080, now + 0.45);
    oscB.frequency.exponentialRampToValueAtTime(510, now + 0.88);

    // Vibrato LFO for authentic whinny quiver
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.setValueAtTime(17, now);
    lfoGain.gain.setValueAtTime(48, now);
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1120, now);
    filter.Q.setValueAtTime(2.2, now);

    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.14, now + 0.04);
    master.gain.linearRampToValueAtTime(0.11, now + 0.42);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(master);
    master.connect(this.ctx.destination);

    lfo.start(now);
    oscA.start(now);
    oscB.start(now);
    lfo.stop(now + 0.92);
    oscA.stop(now + 0.92);
    oscB.stop(now + 0.92);

    // Galloping hoofbeat cadence
    for (let i = 0; i < 8; i++) {
      const delay = 0.22 + i * 0.12 + (i % 2 === 1 ? 0.03 : 0);
      this.playNoiseBurst(0.055, 0.11, 520, 'bandpass', delay, 1.4);
      this.playTone(125, 62, 0.06, 'triangle', 0.09, delay);
    }
  }

  /** Heavy limestone apartment crash & tumbling rubble thunder. */
  playBuildingCrash(): void {
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;
    // Sub-bass earth impact + concrete boom
    this.playTone(120, 28, 0.85, 'sine', 0.24, 0);
    this.playTone(86, 32, 0.72, 'triangle', 0.18, 0.02);
    this.playNoiseBurst(0.95, 0.24, 520, 'lowpass', 0, 0.8);
    // Secondary debris & shattering limestone slabs
    for (let i = 0; i < 5; i++) {
      const d = 0.14 + i * 0.14;
      this.playNoiseBurst(0.24, 0.12 - i * 0.015, 950 - i * 110, 'bandpass', d, 1.1);
      this.playTone(95 - i * 8, 40, 0.18, 'sawtooth', 0.055, d);
    }
  }
}
