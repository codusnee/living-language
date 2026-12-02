// Generative sound for Living Language. Everything is synthesised with Web Audio: no files.
// Night: a low breath inside the hourglass, a thin hiss of sand through the neck, a dry crumble
// whenever a word dies. Dawn: a soft open chord. Day: the scrape of sand under the hand,
// a held tone when a word is found, a thump and a pour when something is buried, wind when idle.
export const SOUND_KEY = 'living-language.sound';

// How busy the falling thread is at time t: deaths whose grains are passing the neck right now.
export function streamLevel(deaths, t) {
  let n = 0;
  for (const d of deaths ?? []) { const a = t - d; if (a > 1.9 && a < 4.6) n++; }
  return 1 - Math.exp(-n / 2.2);
}

// Deaths between two moments (for one crumble per word).
export function deathsBetween(deaths, from, to) {
  let n = 0;
  for (const d of deaths ?? []) if (d > from && d <= to) n++;
  return n;
}

// Hand/pointer speed (world units per second) → scrape level 0..1.
export const sweepLevel = speed => Math.max(0, Math.min(1, (speed - .15) / 6));

export class SandSound {
  constructor(makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)()) {
    this.makeContext = makeContext;
    this.ctx = null;
    this.muted = false;
    this.ready = false;
  }

  // Call from a user gesture (browsers start audio only then). Safe to call repeatedly.
  enable() {
    if (!this.ctx) {
      try { this.ctx = this.makeContext(); } catch { return false; }
      this.build();
    }
    if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume().catch(() => {});
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : .8, this.ctx.currentTime, .15);
  }

  build() {
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3.5; comp.attack.value = .01; comp.release.value = .3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : .8;
    this.master.connect(comp);
    // Two seconds of noise, reused by every grainy voice.
    const length = ctx.sampleRate * 2, buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = .99765 * b0 + white * .099; b1 = .963 * b1 + white * .2965; b2 = .57 * b2 + white * 1.0526;
      data[i] = (b0 + b1 + b2 + white * .1848) * .18;
    }
    this.noise = buffer;
    const loop = () => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.start(); return s; };
    const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes.at(-1); };
    const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };

    // Night breath: two low tones breathing slowly.
    this.droneGain = gain(0);
    const drone = filter('lowpass', 380, .5);
    for (const [type, f, detune] of [['sine', 55, 0], ['triangle', 82.4, 4], ['sine', 110, -6]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.start();
      chain(o, gain(type === 'triangle' ? .35 : .5), drone);
    }
    // Slow breathing inside the voice (multiplies 0.7..1.3), separate from the fade so silence stays silent.
    const breath = gain(1), lfo = ctx.createOscillator(); lfo.frequency.value = .07; lfo.start();
    const depth = gain(.3); chain(lfo, depth); depth.connect(breath.gain);
    chain(drone, breath, this.droneGain, this.master);

    // Dawn: an open chord that rises with the light.
    this.dawnGain = gain(0);
    const dawn = filter('lowpass', 2400, .4);
    for (const f of [220, 329.6, 440, 554.4]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (Math.random() - .5) * 8; o.start();
      chain(o, gain(.22), dawn);
    }
    chain(dawn, this.dawnGain, this.master);

    // The thread of sand through the neck: high, dry hiss.
    this.streamGain = gain(0);
    chain(loop(), filter('highpass', 2500), filter('bandpass', 5200, .9), this.streamGain, this.master);

    // Sand under the hand: band of noise that brightens with speed.
    this.sweepFilter = filter('bandpass', 1200, 1.1);
    this.sweepGain = gain(0);
    chain(loop(), this.sweepFilter, this.sweepGain, this.master);

    // Wind for the idle hours.
    this.windFilter = filter('bandpass', 420, .6);
    this.windGain = gain(0);
    chain(loop(), filter('lowpass', 900), this.windFilter, this.windGain, this.master);
    this.ready = true;
  }

  // Continuous voices; call every frame. state: {opening: seconds|null, deaths, sweep, drawing, wind}
  update(state, at = this.ctx?.currentTime) {
    if (!this.ready) return;
    const t = state.opening;
    const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const night = t == null ? 0 : smooth(.3, 3, t) * (1 - smooth(23.5, 28.5, t));
    const dawn = t == null ? 0 : smooth(24, 27.5, t) * (1 - smooth(29, 30, t));
    const stream = t == null ? 0 : streamLevel(state.deaths, t);
    const sweep = sweepLevel(state.sweep ?? 0);
    this.droneGain.gain.setTargetAtTime(night * .11, at, .3);
    this.dawnGain.gain.setTargetAtTime(dawn * .07, at, .6);
    this.streamGain.gain.setTargetAtTime(stream * .11 * (.75 + .25 * Math.random()), at, .05);
    this.sweepFilter.frequency.setTargetAtTime((state.drawing ? 2600 : 900) + sweep * 1600, at, .05);
    this.sweepGain.gain.setTargetAtTime(sweep * (state.drawing ? .1 : .2), at, .04);
    const gust = (state.wind ?? 0) * (.6 + .4 * Math.sin((at ?? 0) * .45) * Math.sin((at ?? 0) * .17 + 1));
    this.windFilter.frequency.setTargetAtTime(300 + gust * 500, at, .4);
    this.windGain.gain.setTargetAtTime(gust * .12, at, .5);
  }

  // A short burst of filtered noise.
  grain(at, { freq = 3000, q = 2, gain = .07, length = .06 } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + .004); g.gain.exponentialRampToValueAtTime(.0001, at + length);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(at, Math.random() * 1.5, length + .05);
  }

  tone(at, freqs, { gain = .05, attack = .03, length = 2.5, type = 'sine' } = {}) {
    const ctx = this.ctx, g = ctx.createGain();
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + length);
    g.connect(this.master);
    for (const f of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(g); o.start(at); o.stop(at + length + .1); }
  }

  // A word loses its strokes.
  crumble(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    for (let i = 0; i < 4; i++) this.grain(at + i * (.025 + Math.random() * .03), { freq: 1800 + Math.random() * 2600, q: 1.6, gain: .045 + Math.random() * .03, length: .05 + Math.random() * .05 });
  }
  // A word comes up out of the sand.
  reveal(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    this.tone(at, [261.6, 392], { gain: .045, attack: .4, length: 3.2 });
    this.crumble(at + .1);
  }
  // It falls apart and blows away.
  scatter(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    for (let i = 0; i < 14; i++) this.grain(at + i * .09 + Math.random() * .05, { freq: 2200 + Math.random() * 3000, q: 1.4, gain: .04, length: .07 });
  }
  // It stays: a warm low tone.
  settle(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    this.tone(at, [130.8, 196], { gain: .07, attack: .6, length: 4 });
  }
  // Buried: a soft thump, then sand pouring over it.
  bury(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(80, at); o.frequency.exponentialRampToValueAtTime(38, at + .45);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.3, at + .01); g.gain.exponentialRampToValueAtTime(.0001, at + .6);
    o.connect(g); g.connect(this.master); o.start(at); o.stop(at + .7);
    this.grain(at + .2, { freq: 900, q: .6, gain: .06, length: 2.4 });
  }
  // Handwriting comes back: a faint high shimmer.
  replay(at = this.ctx?.currentTime) {
    if (!this.ready) return;
    this.tone(at, [659.3, 987.8], { gain: .022, attack: .5, length: 3 });
  }
}
