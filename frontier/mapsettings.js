"use strict";

// Map generator v8 ticket 1: one validated settings object, presets and a shareable map code.
// No terrain is built here. The settings sit in the colony configuration as `mapSettings` (optional,
// only written when given) and the v8 generator will read them in ticket 2 onward. Every field is
// an integer, so the settings round-trip through a save and through the map code unchanged.
const MAPGEN_SIZES = Object.freeze(["compact", "standard", "expansive", "large", "huge"]);
// Each slider: [label, min, max, default]. Percent unless stated.
const MAPGEN_SLIDERS = Object.freeze({
  roughness: ["Terrain roughness", 25, 300, 100],
  water: ["Water coverage", 0, 60, 18],
  lakeSize: ["Lake size", 25, 300, 100],
  trees: ["Tree cover", 25, 300, 100],
  cliffs: ["Cliffs", 0, 300, 100],
  start: ["Starting area radius (tiles)", 8, 24, 12],
});
const MAPGEN_RESOURCES = Object.freeze(Object.keys(FRONTIER_PATCH_RESOURCES));
const MAPGEN_AXES = Object.freeze(Object.keys(FRONTIER_PATCH_AXES));
const MAPGEN_PATCH_RANGE = Object.freeze([25, 600]);

const mapgenBase = () => ({
  seed: 197, size: "standard",
  ...Object.fromEntries(Object.entries(MAPGEN_SLIDERS).map(([key, row]) => [key, row[3]])),
  patchSettings: Object.fromEntries(MAPGEN_RESOURCES.map(item => [item, { ...FRONTIER_PATCH_DEFAULTS[item] }])),
});

// A preset only lists what it changes. `patch(item, axis, value)` sets one resource slider.
const MAPGEN_PRESETS = Object.freeze({
  standard: Object.freeze({ label: "Standard", why: "Balanced land and water, ore and clay within reach.", set: {} }),
  rich: Object.freeze({ label: "Rich start", why: "A wide start and rich patches: a gentle first week.",
    set: { start: 18, patches: { frequency: 150, size: 150, richness: 200 } } }),
  sparse: Object.freeze({ label: "Sparse and long", why: "Small start, scarce patches: the crew must travel and haul.",
    set: { start: 9, trees: 60, patches: { frequency: 50, size: 75, richness: 60 } } }),
  islands: Object.freeze({ label: "Islands", why: "Lots of water, small lakes joined into seas, tight land.",
    set: { water: 45, lakeSize: 200, roughness: 150 } }),
  // M6.5 Relay ticket 9: the Dry valley scenario's world (frontier/scenarios.js).
  dry: Object.freeze({ label: "Dry valley", why: "Little open water: the camp must win its water.", set: { water: 6 } }),
});

function mapgenSettings(input) {
  const base = mapgenBase();
  const out = { ...base, patchSettings: base.patchSettings };
  input ??= {};
  if (typeof input !== "object" || Array.isArray(input)) throw new Error("Map settings must be an object.");
  const seed = input.seed ?? base.seed;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Enter a seed from 0 to 4294967295.");
  out.seed = seed;
  const size = input.size ?? base.size;
  if (!MAPGEN_SIZES.includes(size)) throw new Error(`Choose a map size: ${MAPGEN_SIZES.join(", ")}.`);
  out.size = size;
  for (const [key, [label, min, max]] of Object.entries(MAPGEN_SLIDERS)) {
    const value = input[key] ?? base[key];
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Set ${label.toLowerCase()} from ${min} to ${max}.`);
    out[key] = value;
  }
  const patches = {};
  for (const item of MAPGEN_RESOURCES) {
    patches[item] = {};
    for (const axis of MAPGEN_AXES) {
      const value = input.patchSettings?.[item]?.[axis] ?? base.patchSettings[item][axis];
      if (!Number.isInteger(value) || value < MAPGEN_PATCH_RANGE[0] || value > MAPGEN_PATCH_RANGE[1])
        throw new Error(`Set ${item.toLowerCase()} ${FRONTIER_PATCH_AXES[axis].toLowerCase()} from ${MAPGEN_PATCH_RANGE[0]}% to ${MAPGEN_PATCH_RANGE[1]}%.`);
      patches[item][axis] = value;
    }
    Object.freeze(patches[item]);
  }
  out.patchSettings = Object.freeze(patches);
  return Object.freeze(out);
}

function mapgenPreset(name, seed = 197) {
  const preset = MAPGEN_PRESETS[name];
  if (!preset) throw new Error(`Unknown preset "${name}".`);
  const { patches, ...rest } = preset.set;
  const settings = { ...mapgenBase(), ...rest, seed };
  if (patches) {
    settings.patchSettings = Object.fromEntries(MAPGEN_RESOURCES.map(item => [item,
      Object.fromEntries(MAPGEN_AXES.map(axis => [axis, patches[axis]]))]));
  }
  return mapgenSettings(settings);
}

// The map code: "AV8-" + dot-separated base-36 integers + "-" + a two-character check. Order is fixed:
// seed, size index, the sliders in MAPGEN_SLIDERS order, then every resource's frequency, size, richness.
function mapgenVector(settings) {
  return [settings.seed, MAPGEN_SIZES.indexOf(settings.size), ...Object.keys(MAPGEN_SLIDERS).map(key => settings[key]),
    ...MAPGEN_RESOURCES.flatMap(item => MAPGEN_AXES.map(axis => settings.patchSettings[item][axis]))];
}
function mapgenCheck(body) {
  let hash = 2166136261;
  for (let i = 0; i < body.length; i += 1) hash = Math.imul(hash ^ body.charCodeAt(i), 16777619) >>> 0;
  return (hash % 1296).toString(36).padStart(2, "0");
}
function mapCode(input) {
  const body = mapgenVector(mapgenSettings(input)).map(value => value.toString(36)).join(".");
  return `AV8-${body}-${mapgenCheck(body)}`;
}
function parseMapCode(code) {
  const match = /^AV8-([0-9a-z.]+)-([0-9a-z]{2})$/.exec(typeof code === "string" ? code.trim().toLowerCase().replace(/^av8/, "AV8") : "");
  if (!match) throw new Error("That is not a map code. A code starts AV8- and has no spaces.");
  if (mapgenCheck(match[1]) !== match[2]) throw new Error("That map code has a typo: its check characters do not match.");
  const numbers = match[1].split(".").map(part => parseInt(part, 36));
  const sliders = Object.keys(MAPGEN_SLIDERS);
  if (numbers.length !== 2 + sliders.length + MAPGEN_RESOURCES.length * MAPGEN_AXES.length || numbers.some(n => !Number.isInteger(n)))
    throw new Error("That map code is the wrong length.");
  const [seed, sizeIndex, ...rest] = numbers;
  const settings = { seed, size: MAPGEN_SIZES[sizeIndex] };
  sliders.forEach((key, i) => { settings[key] = rest[i]; });
  settings.patchSettings = Object.fromEntries(MAPGEN_RESOURCES.map((item, r) => [item,
    Object.fromEntries(MAPGEN_AXES.map((axis, a) => [axis, rest[sliders.length + r * MAPGEN_AXES.length + a]]))]));
  return mapgenSettings(settings);
}
