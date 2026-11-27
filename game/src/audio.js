// Skyward Courier — synthesized sound. No audio files: the engine, the warnings and the
// little melodies are all Web Audio oscillators and filtered noise, started on the
// first pilot input because browsers require a gesture before sound may play.

export class Sound {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.noiseGain = null;
    this.lastWarnAt = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      this.master = master;

      // Engine: a low sawtooth whose pitch follows the throttle, plus breath noise.
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 42;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      osc.connect(filter).connect(oscGain).connect(master);
      osc.start();
      this.engineOsc = osc;
      this.engineFilter = filter;
      this.engineGain = oscGain;

      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 700;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.0;
      noise.connect(noiseFilter).connect(noiseGain).connect(master);
      noise.start();
      this.noiseGain = noiseGain;
    } catch {
      this.ctx = null; // sound is decoration; the game must run without it
    }
  }

  engine(throttle, speedRatio, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 38 + throttle * 55 + speedRatio * 12;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(240 + throttle * 500, t, 0.1);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.075 : 0, t, 0.12);
    this.noiseGain.gain.setTargetAtTime(running ? 0.008 + speedRatio * 0.03 : 0, t, 0.15);
  }

  tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  ringChime() {
    this.tone(880, 0, 0.22);
    this.tone(1318, 0.07, 0.3);
  }

  starTwinkle() {
    this.tone(1568, 0, 0.12, 'triangle', 0.12);
    this.tone(2093, 0.05, 0.16, 'triangle', 0.1);
  }

  warn() {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this.lastWarnAt < 620) return;
    this.lastWarnAt = now;
    this.tone(196, 0, 0.14, 'square', 0.07);
    this.tone(196, 0.2, 0.14, 'square', 0.07);
  }

  thud() {
    if (!this.ctx) return;
    this.tone(64, 0, 0.5, 'sine', 0.4);
    this.tone(41, 0.03, 0.7, 'sine', 0.35);
  }

  successJingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => this.tone(n, i * 0.11, 0.34, 'triangle', 0.15));
  }

  click() {
    this.tone(660, 0, 0.06, 'triangle', 0.08);
  }
}
