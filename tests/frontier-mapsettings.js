"use strict";

// Map generator v8 ticket 1: settings validation, presets, map code, and the save round trip.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { MAPGEN_SIZES, MAPGEN_SLIDERS, MAPGEN_PRESETS, mapgenSettings, mapgenPreset, mapCode, parseMapCode } = require("../frontier");

// Defaults fill in everything and are frozen.
const defaults = mapgenSettings();
assert.equal(defaults.seed, 197); assert.equal(defaults.size, "standard");
for (const [key, row] of Object.entries(MAPGEN_SLIDERS)) assert.equal(defaults[key], row[3], key);
assert(Object.isFrozen(defaults) && Object.isFrozen(defaults.patchSettings.Wood));
assert.deepEqual(mapgenSettings({}), defaults);

// Every slider rejects a value just outside its range and accepts both ends.
for (const [key, [, min, max]] of Object.entries(MAPGEN_SLIDERS)) {
  assert.throws(() => mapgenSettings({ [key]: min - 1 }), /Set /, `${key} below`);
  assert.throws(() => mapgenSettings({ [key]: max + 1 }), /Set /, `${key} above`);
  assert.throws(() => mapgenSettings({ [key]: 1.5 }), /Set /, `${key} fraction`);
  assert.equal(mapgenSettings({ [key]: min })[key], min);
  assert.equal(mapgenSettings({ [key]: max })[key], max);
}
assert.throws(() => mapgenSettings({ seed: -1 }), /seed/);
assert.throws(() => mapgenSettings({ seed: 2 ** 32 }), /seed/);
assert.throws(() => mapgenSettings({ size: "vast" }), /map size/);
assert.throws(() => mapgenSettings({ patchSettings: { Ore: { richness: 24 } } }), /ore richness/);
assert.throws(() => mapgenSettings({ patchSettings: { Ore: { richness: 601 } } }), /ore richness/);
assert.throws(() => mapgenSettings("standard"), /object/);
assert.equal(mapgenSettings({ patchSettings: { Ore: { richness: 300 } } }).patchSettings.Ore.frequency, 100);

// Presets are valid, different from one another, and keep the seed.
const presets = Object.keys(MAPGEN_PRESETS);
assert.deepEqual(presets, ["standard", "rich", "sparse", "islands", "dry"]);
assert.deepEqual(mapgenPreset("standard"), defaults);
const seen = new Set();
for (const name of presets) {
  const settings = mapgenPreset(name, 4242);
  assert.equal(settings.seed, 4242);
  assert(MAPGEN_PRESETS[name].why.length > 10);
  seen.add(JSON.stringify(settings));
}
assert.equal(seen.size, presets.length);
assert(mapgenPreset("rich").patchSettings.Ore.richness > mapgenPreset("sparse").patchSettings.Ore.richness);
assert(mapgenPreset("rich").start > mapgenPreset("sparse").start);
assert(mapgenPreset("islands").water > defaults.water);
assert(mapgenPreset("dry").water < defaults.water);
assert.throws(() => mapgenPreset("flat"), /Unknown preset/);

// The map code round-trips every preset and an odd mix, and rejects damage.
for (const name of presets) assert.deepEqual(parseMapCode(mapCode(mapgenPreset(name, 123456))), mapgenPreset(name, 123456));
const odd = mapgenSettings({ seed: 0xffffffff, size: "expansive", roughness: 25, water: 0, cliffs: 300, start: 24,
  patchSettings: { Clay: { frequency: 600, size: 25, richness: 333 } } });
assert.deepEqual(parseMapCode(mapCode(odd)), odd);
const code = mapCode(defaults);
assert.match(code, /^AV8-[0-9a-z.]+-[0-9a-z]{2}$/);
assert.equal(code, mapCode(defaults), "the code is stable");
assert.deepEqual(parseMapCode(`  ${code.toUpperCase().replace("AV8", "av8")}  `), defaults, "case and spaces are forgiven");
assert.throws(() => parseMapCode("hello"), /not a map code/);
assert.throws(() => parseMapCode(null), /not a map code/);
assert.throws(() => parseMapCode(code.slice(0, -1) + (code.endsWith("0") ? "1" : "0")), /typo/);
const parts = code.split("-"), body = parts[1].split(".");
body[2] = (parseInt(body[2], 36) + 1).toString(36);
assert.throws(() => parseMapCode(`AV8-${body.join(".")}-${parts[2]}`), /typo/);
assert.throws(() => parseMapCode("AV8-1.2-00"), /typo|wrong length/);
assert.equal(MAPGEN_SIZES.length, 5);

// The configuration keeps validated settings only when given; saves round-trip them; old configs are unchanged.
const config = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, seed: 197, size: "expansive" };
const plain = new Colony({ ...config, patchSettings: mapgenSettings().patchSettings });
assert(!("mapSettings" in plain.configuration));
const withSettings = new Colony({ ...config, patchSettings: mapgenSettings().patchSettings, mapSettings: mapgenPreset("rich", 197) });
assert.deepEqual(withSettings.configuration.mapSettings, mapgenPreset("rich", 197));
assert.throws(() => new Colony({ ...config, patchSettings: mapgenSettings().patchSettings, mapSettings: { water: 99 } }), /water coverage/);
const loaded = Colony.fromSave(withSettings.exportSave());
assert.deepEqual(loaded.configuration.mapSettings, mapgenPreset("rich", 197));
assert.deepEqual(loaded.map.camp, withSettings.map.camp, "settings alone do not change a v7 map");
assert.deepEqual(loaded.map.camp, plain.map.camp);
console.log("mapsettings ok");
