// Sound, synthesised live with WebAudio: a puttering engine whose pitch and
// volume follow the throttle, wind rush with speed, and little chimes for
// rings, cargo and the debrief. Nothing is loaded; M mutes.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Must be called from a user gesture; safe to call repeatedly. */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, chopped by the prop rate.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    this.engineOscA = ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscB = ctx.createOscillator();
    this.engineOscB.type = 'square';
    this.engineOscA.connect(filter);
    this.engineOscB.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOscA.start();
    this.engineOscB.start();

    // Wind: filtered noise, louder with airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  }

  /** Follow the flight each frame; silent until start() has run. */
  update(flight, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 42 + flight.throttle * 58 + flight.speed * 0.12 : 0;
    this.engineOscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOscB.frequency.setTargetAtTime(rpm * 2.02, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + flight.throttle * 0.11 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, flight.speed * 0.0013) : 0, t, 0.2);
  }

  tone(freq, delay, length, type = 'sine', volume = 0.22) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  ring() { this.tone(880, 0, 0.35); this.tone(1318, 0.09, 0.45); }
  dropHit() { this.tone(659, 0, 0.3); this.tone(988, 0.1, 0.4); this.tone(1318, 0.2, 0.55); }
  dropMiss() { this.tone(220, 0, 0.35, 'triangle', 0.18); }
  warn() { this.tone(1175, 0, 0.16, 'square', 0.07); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.13, 0.6)); }
  crash() {
    this.tone(90, 0, 0.8, 'sawtooth', 0.3);
    this.tone(55, 0.05, 1.0, 'triangle', 0.34);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
