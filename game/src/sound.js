// Qorvath Banner — every sound is synthesized with WebAudio. No files,
// no network. The context is created lazily on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, delay = 0, low = 400, high = 2400 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(high, t0);
  filter.frequency.exponentialRampToValueAtTime(low, t0 + dur);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.06 }); },
  step() { noise(0.05, { gain: 0.035, low: 300, high: 700 }); },
  swing() { noise(0.14, { gain: 0.09, low: 500, high: 3200 }); },
  bow() { tone(220, 0.12, { type: 'sawtooth', gain: 0.045, slide: 500 }); noise(0.1, { gain: 0.05, low: 900, high: 3600 }); },
  hit() { noise(0.16, { gain: 0.16, low: 160, high: 900 }); tone(110, 0.16, { type: 'square', gain: 0.07, slide: -50 }); },
  miss() { noise(0.18, { gain: 0.07, low: 700, high: 3800 }); },
  shield() { tone(520, 0.22, { type: 'triangle', gain: 0.09 }); tone(780, 0.3, { type: 'triangle', gain: 0.07, delay: 0.07 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.28, { type: 'sine', gain: 0.08, delay: i * 0.09 })); },
  nova() { noise(0.5, { gain: 0.2, low: 90, high: 2600 }); tone(70, 0.5, { type: 'sine', gain: 0.16, slide: -30 }); },
  shove() { noise(0.2, { gain: 0.13, low: 200, high: 1200 }); tone(150, 0.2, { type: 'square', gain: 0.06, slide: -70 }); },
  death() { tone(300, 0.45, { type: 'sawtooth', gain: 0.06, slide: -220 }); },
  turn() { tone(392, 0.14, { type: 'triangle', gain: 0.08 }); tone(587, 0.2, { type: 'triangle', gain: 0.08, delay: 0.1 }); },
  enemyTurn() { tone(196, 0.25, { type: 'triangle', gain: 0.09 }); tone(147, 0.35, { type: 'triangle', gain: 0.09, delay: 0.12 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.1, delay: i * 0.14 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.09, delay: i * 0.18 })); },
};
