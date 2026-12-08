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
}
