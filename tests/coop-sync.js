"use strict";

// Live co-op sync core (coop-sync.js): a guest copy loaded from the host's save, fed the host's ticks and
// tick-stamped commands, stays identical; a guest's own command reaches the host and comes back; a copy
// that drifts is caught by the checksum and reloaded; the game holds COOP_MAX_PLAYERS.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, runTo } = require("./helpers");
const { FrontierColony } = require("../frontier");
const { installCoopHook, coopSetHook, CoopHost, CoopGuest, COOP_MAX_PLAYERS } = require("../coop-sync");

installCoopHook(FrontierColony.prototype);

const config = frontierConfig({ version: 8, preset: "standard", flags: { ...NEW_COLONY, households: true, research: true, fog: true } });
const host = runTo(new FrontierColony(config), 2400);
let clock = 0;
const session = new CoopHost({ colony: host, now: () => clock });

// An ordered channel each way, delivered when the test says (a slow network).
const toGuest = [];
const toHost = [];
const guest = new CoopGuest({
  load: save => Colony.fromSave(save),
  shown: () => {},
  send: message => toHost.push(JSON.parse(JSON.stringify(message))),
});
const refused = [];
guest.onRefused = message => refused.push(message);
const player = session.add(message => toGuest.push(JSON.parse(JSON.stringify(message))));
assert.equal(player.id, "p1");

function deliver() {
  coopSetHook(session);
  while (toHost.length) session.receive(player.id, toHost.shift());
  while (toGuest.length) guest.receive(toGuest.shift());
}
// The host plays `ticks` at 1x in 16 ms frames; the guest pumps the same frames, a few frames behind.
function play(ticks, during = null) {
  for (let done = 0; done < ticks; done++) {
    coopSetHook(session);
    host.step();
    clock += 16;
    session.pulse(1);
    during?.(done);
    if (done % 7 === 0) deliver();
    coopSetHook(guest);
    guest.pump(16);
  }
  clock += 40;
  session.pulse(1);
  deliver();
  coopSetHook(guest);
  for (let i = 0; i < 200 && guest.colony.tick < host.tick; i++) guest.pump(16);
  coopSetHook(session);
}

deliver();
assert.equal(guest.colony.tick, host.tick, "the welcome carries the host's save");
assert.equal(guest.colony.exportSave(), host.exportSave());

// A blueprint tile the host can place: the first open stockpile site near camp.
function openTile(colony, kind) {
  const [cx, cy] = colony.map.camp;
  for (let r = 3; r < 20; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (const dy of [-r, r]) {
        const tile = [cx + dx, cy + dy];
        if (colony.blueprintFit(kind, tile, 0).ok) return tile;
      }
    }
  }
  return null;
}

// The host's own commands, between ticks.
play(900, done => {
  if (done === 100) {
    const tile = openTile(host, "stockpile");
    assert.ok(tile, "an open stockpile tile");
    assert.equal(host.placeBlueprint("stockpile", tile, 0).ok, true);
  }
  if (done === 300) host.setPace({ batchDuration: 2 });
});
assert.equal(guest.colony.tick, host.tick);
assert.equal(guest.colony.exportSave(), host.exportSave(), "host commands replay at the same tick");
assert.equal(guest.colony.blueprints.length, host.blueprints.length);
assert.equal(guest.resyncs, 0);

// A guest command: the page gets a stand-in answer, the host runs it and every copy gets it back.
coopSetHook(guest);
const tile = openTile(guest.colony, "stockpile");
const before = host.blueprints.length;
assert.deepEqual(guest.colony.placeBlueprint("stockpile", tile, 0), { ok: true, pending: true });
assert.equal(guest.colony.blueprints.length, before, "the guest's copy waits for the host");
coopSetHook(guest);
assert.equal(guest.colony.placeBlueprint("stockpile", [-5, -5], 0).ok, true, "even a bad one is answered later");
play(600);
assert.equal(host.blueprints.length, before + 1, "the host placed the guest's blueprint");
assert.equal(refused.length, 1, "the bad tile came back refused");
assert.equal(guest.colony.exportSave(), host.exportSave(), "the guest's command replays everywhere");
assert.equal(guest.resyncs, 0);

// A drifted copy is caught by the next checksum and reloaded from a snapshot.
coopSetHook(null);
guest.colony.setPace({ urgency: 3 });
play(400);
assert.equal(guest.resyncs, 1, "one resync");
play(400);
assert.equal(guest.colony.exportSave(), host.exportSave(), "back in step after the snapshot");

// A new colony on the host reloads every guest.
const fresh = new FrontierColony(frontierConfig({ version: 8, seed: 4242, preset: "standard", flags: NEW_COLONY }));
session.replaced(fresh);
deliver();
assert.equal(guest.colony.configuration.seed, 4242);
assert.equal(guest.colony.exportSave(), fresh.exportSave());

// The game is full at COOP_MAX_PLAYERS; leaving frees the seat.
const extra = [];
for (let i = session.players.length; i < COOP_MAX_PLAYERS; i++) session.add(() => {});
assert.equal(session.add(message => extra.push(message)), null);
assert.deepEqual(extra, [{ type: "full" }]);
session.remove(player.id);
assert.ok(!session.full() || COOP_MAX_PLAYERS === 1);

// Looks (cursor, hover, selection) relay from guest to host and on to other guests.
coopSetHook(null);
const second = session.add(() => {});
session.receive(second.id, { type: "look", at: [3, 4], hover: "farm", sel: null });
assert.deepEqual(session.looks.get(second.id).at, [3, 4]);

console.log("coop-sync: pass");
