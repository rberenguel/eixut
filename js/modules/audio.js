// Procedural Web Audio API sound effects for tactile combat feedback

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _ready() {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return false;
    return true;
  }

  _noiseBurst(duration, filterFreq, filterType = "bandpass", q = 1.0, volume = 0.4, endFreq = null) {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  _tone(type, startFreq, endFreq, duration, volume = 0.3, delay = 0) {
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.008, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playDash() {
    if (!this._ready()) return;
    // Crisp foot-push thump + quick air whoosh
    this._tone("triangle", 150, 52, 0.09, 0.35);
    this._noiseBurst(0.11, 1400, "bandpass", 1.2, 0.28, 320);
  }

  playChargeReady(isHard = false) {
    if (!this._ready()) return;
    if (isHard) {
      this._tone("sine", 520, 780, 0.14, 0.22);
      this._tone("triangle", 1040, 1560, 0.12, 0.12, 0.02);
    } else {
      this._tone("triangle", 340, 480, 0.08, 0.16);
    }
  }

  playSlash(isHard = false) {
    if (!this._ready()) return;
    if (isHard) {
      this._noiseBurst(0.22, 2400, "bandpass", 0.9, 0.55, 220);
      this._tone("sawtooth", 240, 68, 0.18, 0.35);
      this._tone("sine", 880, 320, 0.14, 0.18);
    } else {
      this._noiseBurst(0.15, 2800, "bandpass", 1.2, 0.4, 420);
      this._tone("triangle", 320, 110, 0.11, 0.22);
    }
  }

  playShotgun() {
    if (!this._ready()) return;
    this._tone("sine", 140, 34, 0.22, 0.6);
    this._noiseBurst(0.24, 1800, "lowpass", 0.8, 0.7, 160);
  }

  playHit(isHard = false) {
    if (!this._ready()) return;
    const vol = isHard ? 0.55 : 0.42;
    this._tone("square", isHard ? 170 : 210, 55, 0.11, vol * 0.65);
    this._noiseBurst(0.09, isHard ? 1600 : 2200, "bandpass", 1.0, vol, 300);
  }

  playKill() {
    if (!this._ready()) return;
    this._tone("sine", 130, 32, 0.26, 0.6);
    this._tone("sawtooth", 190, 48, 0.18, 0.28);
    this._noiseBurst(0.2, 1400, "lowpass", 0.9, 0.5, 180);
  }

  playShield() {
    if (!this._ready()) return;
    this._tone("sine", 420, 640, 0.13, 0.22);
    this._tone("triangle", 210, 310, 0.15, 0.2);
  }

  playParry() {
    if (!this._ready()) return;
    // Crisp metallic sword-clang / parry ring
    this._tone("sine", 980, 1480, 0.22, 0.35);
    this._tone("triangle", 1480, 1960, 0.18, 0.22, 0.015);
    this._noiseBurst(0.07, 4200, "highpass", 1.0, 0.35);
  }

  playPlayerHit() {
    if (!this._ready()) return;
    this._tone("sawtooth", 150, 42, 0.28, 0.55);
    this._tone("square", 95, 36, 0.25, 0.35);
    this._noiseBurst(0.22, 900, "lowpass", 1.0, 0.55, 120);
  }

  playEnemyFire() {
    if (!this._ready()) return;
    this._tone("sawtooth", 560, 180, 0.09, 0.16);
    this._noiseBurst(0.06, 2600, "bandpass", 1.5, 0.15, 600);
  }

  playEnemyStun() {
    if (!this._ready()) return;
    this._tone("triangle", 280, 90, 0.18, 0.32);
    this._noiseBurst(0.1, 700, "lowpass", 1.0, 0.3);
  }

  playPickup() {
    if (!this._ready()) return;
    this._tone("sine", 523.25, 523.25, 0.09, 0.22, 0);
    this._tone("sine", 783.99, 783.99, 0.16, 0.26, 0.07);
  }

  playDoorOpen() {
    if (!this._ready()) return;
    this._tone("triangle", 220, 330, 0.25, 0.22);
    this._tone("sine", 440, 660, 0.3, 0.18, 0.08);
  }

  playNoEnergy() {
    if (!this._ready()) return;
    this._tone("square", 120, 85, 0.07, 0.14);
  }

  playDraftOpen() {
    if (!this._ready()) return;
    this._tone("triangle", 260, 390, 0.14, 0.16);
    this._tone("sine", 520, 580, 0.16, 0.1, 0.04);
  }

  playDraftSelect() {
    if (!this._ready()) return;
    this._tone("triangle", 330, 520, 0.14, 0.22);
    this._tone("sine", 660, 880, 0.18, 0.16, 0.05);
  }

  playSealBreak(allBroken = false) {
    if (!this._ready()) return;
    this._tone("sawtooth", 180, 55, 0.35, 0.35);
    this._tone("sine", 440, 880, 0.45, 0.25, 0.05);
    this._noiseBurst(0.28, 1800, "bandpass", 1.2, 0.45, 300);
    if (allBroken) {
      this._tone("triangle", 523.25, 1046.5, 0.65, 0.28, 0.16);
      this._tone("sine", 659.25, 1318.5, 0.65, 0.22, 0.24);
    }
  }
}

export const sound = new SoundEngine();
