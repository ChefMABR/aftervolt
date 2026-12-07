"use strict";

// Sound for Aftervolt, all synthesised with Web Audio: no audio files. UI clicks, radio blips,
// a machine hum that follows how much is running, wind by day and crickets and a hum at night.
// Display only: it reads the colony and never touches a rule or a save. The mute choice is kept
// in this browser under SOUND_KEY. Browsers only allow audio after a click or key press, so the
// audio context is built on the first one.
const SOUND_KEY = "aftervolt:sound";
const SOUND_MASTER = 0.7;
const BLIP_GAP_MS = 600;

// How loud each ambient layer should be for the colony's state. Pure, so a test can read it.
// Paused is silent; the machine hum grows with each running machine up to three.
function soundMix({ night = false, machines = 0, powered = false, paused = false } = {}) {
  if (paused) return { wind: 0, crickets: 0, hum: 0, birds: false };
  return {
    wind: night ? 0.035 : 0.07,
    crickets: night ? 0.02 : 0,
    hum: Math.min(0.12, (powered ? 0.03 : 0) + Math.min(3, machines) * 0.03),
    birds: !night,
  };
}

function createSound({ storage = null, AudioContextClass = null, now = () => Date.now(), setTimer = () => 0, clearTimer = () => {}, random = Math.random } = {}) {
  let muted = false;
  try { muted = storage?.getItem(SOUND_KEY) === "off"; } catch { /* no storage: sound starts on */ }
  let context = null;
  let master = null;
  let layers = null;
  let mix = soundMix({ paused: true });
  let lastBlip = -Infinity;
  let birdTimer = null;
  const listeners = [];

  const supported = Boolean(AudioContextClass);
  const audible = () => Boolean(context) && !muted;

  // One note: a short enveloped oscillator, optionally sweeping from one pitch to another.
  function note({ type = "sine", from, to = from, length = 0.06, gain = 0.2, delay = 0 }) {
    if (!audible()) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + length);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp).connect(master);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function noiseSource() {
    // Two seconds of soft, low-leaning noise, looped. Brown noise reads as wind and engine rumble.
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  function buildLayers() {
    const layer = (source, filterType, frequency) => {
      const filter = context.createBiquadFilter();
      const amp = context.createGain();
      filter.type = filterType;
      filter.frequency.value = frequency;
      amp.gain.value = 0;
      source.connect(filter).connect(amp).connect(master);
      source.start();
      return amp;
    };
    const wind = layer(noiseSource(), "lowpass", 600);
    const hum = layer(noiseSource(), "lowpass", 160);
    // Crickets: soft band-passed noise chopped by a slow oscillator. Not a pure tone: a steady
    // 4 kHz sine rings on phone speakers.
    const cricket = noiseSource();
    const cricketBand = context.createBiquadFilter();
    cricketBand.type = "bandpass";
    cricketBand.frequency.value = 2600;
    cricketBand.Q.value = 0.8;
    const chop = context.createOscillator();
    const chopDepth = context.createGain();
    const crickets = context.createGain();
    chop.frequency.value = 9;
    chopDepth.gain.value = 0.5;
    // The chop modulates its own stage; `crickets` is the level that applyMix() sets, so a level
    // of 0 really silences the layer (a modulator wired into the level would add to it).
    const chopped = context.createGain();
    chopped.gain.value = 0.5;
    crickets.gain.value = 0;
    chop.connect(chopDepth).connect(chopped.gain);
    cricket.connect(cricketBand).connect(chopped).connect(crickets).connect(master);
    cricket.start();
    chop.start();
    return { wind, hum, crickets };
  }

  function applyMix() {
    if (!layers) return;
    const at = context.currentTime;
    for (const [name, level] of Object.entries({ wind: mix.wind, hum: mix.hum, crickets: mix.crickets })) {
      layers[name].gain.setTargetAtTime(muted ? 0 : level, at, 0.4);
    }
    scheduleBird();
  }

  function chirp() {
    const base = 1300 + random() * 700;
    note({ from: base, to: base * 1.4, length: 0.07, gain: 0.04 });
    note({ from: base * 1.3, to: base * 0.9, length: 0.09, gain: 0.03, delay: 0.1 });
  }

  function scheduleBird() {
    const wanted = audible() && mix.birds;
    if (!wanted) {
      if (birdTimer !== null) clearTimer(birdTimer);
      birdTimer = null;
      return;
    }
    if (birdTimer !== null) return;
    birdTimer = setTimer(() => {
      birdTimer = null;
      if (audible() && mix.birds) chirp();
      scheduleBird();
    }, 4000 + random() * 8000);
  }

  const api = {
    get muted() { return muted; },
    get supported() { return supported; },
    get started() { return Boolean(context); },
    mix: () => mix,
    onChange(listener) { listeners.push(listener); },
    // Call from a click or key press. Safe to call again; later calls just resume a suspended context.
    unlock() {
      if (!supported) return false;
      try {
        if (!context) {
          context = new AudioContextClass();
          master = context.createGain();
          master.gain.value = muted ? 0 : SOUND_MASTER;
          // Roll off the top end: small phone speakers make anything above about 3 kHz ring.
          const tame = context.createBiquadFilter();
          tame.type = "lowpass";
          tame.frequency.value = 3000;
          master.connect(tame).connect(context.destination);
          layers = buildLayers();
          applyMix();
        }
        if (context.state === "suspended") context.resume?.();
        return true;
      } catch {
        context = null; // no audio device: the game stays silent
        return false;
      }
    },
    setMuted(value) {
      muted = Boolean(value);
      try { storage?.setItem(SOUND_KEY, muted ? "off" : "on"); } catch { /* a blocked store just means it is not remembered */ }
      if (master) master.gain.setTargetAtTime(muted ? 0 : SOUND_MASTER, context.currentTime, 0.05);
      applyMix();
      for (const listener of listeners) listener(muted);
    },
    toggle() { api.setMuted(!muted); },
    click() { note({ type: "triangle", from: 640, to: 420, length: 0.045, gain: 0.12 }); },
    // A radio blip: two quick tones. Rate-limited so a fast clock cannot turn it into a buzz.
    blip() {
      if (!audible()) return;
      const at = now();
      if (at - lastBlip < BLIP_GAP_MS) return;
      lastBlip = at;
      note({ type: "triangle", from: 880, length: 0.05, gain: 0.05 });
      note({ type: "triangle", from: 660, length: 0.06, gain: 0.05, delay: 0.07 });
    },
    // Steward: a goal met. Three rising notes, rate-limited like the blip.
    chime() {
      if (!audible()) return;
      const at = now();
      if (at - lastBlip < BLIP_GAP_MS) return;
      lastBlip = at;
      [523, 659, 784].forEach((from, step) => note({ type: "triangle", from, length: 0.14, gain: 0.08, delay: step * 0.09 }));
    },
    update(state) {
      mix = soundMix(state);
      applyMix();
    },
    chirp,
  };
  return api;
}

// Wires one sound object to the page: the first click or key unlocks audio, clicks on buttons
// and menus tick, and the Sound button mutes. Called once from world.js.
function startSound({ document, storage, AudioContextClass, now, setTimer, clearTimer }) {
  const sound = createSound({ storage, AudioContextClass, now, setTimer, clearTimer });
  const button = document.getElementById("sound-toggle");
  const label = () => {
    if (!button) return;
    button.setAttribute("aria-pressed", String(!sound.muted));
    button.textContent = sound.muted ? "Sound off" : "Sound on";
    button.title = sound.supported ? "Turn game sound on or off" : "This browser has no Web Audio";
    button.disabled = !sound.supported;
  };
  sound.onChange(label);
  label();
  const unlock = () => sound.unlock();
  document.addEventListener("pointerdown", unlock, true);
  document.addEventListener("keydown", unlock, true);
  document.addEventListener("click", event => {
    const target = event.target?.closest?.("button, summary, select, [role=switch]");
    if (!target || target === button || target.disabled) return;
    sound.click();
  }, true);
  if (button) button.addEventListener("click", () => sound.toggle());
  return sound;
}

if (typeof module !== "undefined") module.exports = { SOUND_KEY, soundMix, createSound, startSound };
