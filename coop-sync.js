"use strict";

// Live co-op, sync core (no DOM, no network; tests/coop-sync.js runs it in Node).
// The host's browser runs the colony. Every guest keeps its own copy in lockstep: the rules are
// deterministic (no Math.random, no clocks), so a copy loaded from the host's save that applies the same
// player commands at the same ticks stays identical. The host stamps each command with its tick, streams
// its tick and speed, and sends a checksum of its save every few seconds; a guest whose copy differs asks
// for a fresh snapshot. Guests never change their copy themselves: their commands go to the host first.
// Messages are plain JSON objects; coop-link.js carries them between browsers.

const COOP_MAX_PLAYERS = 2; // the host and one friend for now; the host relays everything, so more is a number
const COOP_COLORS = Object.freeze(["#f2b134", "#4fc3f7", "#ef6f9a", "#7bd389", "#b48cf2", "#ff8a4c"]);
const COOP_SUM_EVERY_MS = 5000;
const COOP_TICK_EVERY_MS = 33;
const COOP_MAX_BEHIND = 3600; // a guest this many ticks behind reloads a snapshot instead of catching up
const COOP_STEPS_PER_FRAME = 30; // the same cap as ColonyFrameClock
const coopTicksPerSecond = () => (typeof SIM_TICKS_PER_SECOND === "number" ? SIM_TICKS_PER_SECOND : 60);

// The colony methods a player calls from the page, and what a guest's page gets back while the host
// decides: "result" methods return { ok, reason }, "pace" returns the pace, the rest a flag.
const COOP_COMMANDS = Object.freeze({
  placeBlueprint: "result", cancelBuild: "result", pickResearch: "result", setPace: "pace",
  cancelBlueprint: "flag", moveBlueprint: "flag", answerQuestion: "flag", pinPriority: "flag", setFocus: "flag",
  acceptContract: "flag", declineContract: "flag", approveDistrict: "flag", declineDistrict: "flag",
  cancelOrder: "flag", requestSpareTool: "flag", keepPlaying: "flag", closeScenario: "flag",
});

// The active session ({ colony, command(name, args, run) }) or null when playing alone.
let coopHook = null;
// Above zero inside a tick or a command: calls the rules make themselves are never sent anywhere.
let coopDepth = 0;

function coopInside(run) {
  coopDepth++;
  try { return run(); } finally { coopDepth--; }
}

// Wraps step and the command methods on the colony prototype once. With no session, or for any colony
// that is not the session's, the wrappers just call through.
function installCoopHook(proto) {
  if (proto.coopInstalled) return;
  Object.defineProperty(proto, "coopInstalled", { value: true });
  const step = proto.step;
  proto.step = function coopStep(...args) { return coopInside(() => step.apply(this, args)); };
  for (const name of Object.keys(COOP_COMMANDS)) {
    const original = proto[name];
    if (typeof original !== "function") continue;
    proto[name] = function coopCommand(...args) {
      const hook = coopHook;
      if (!hook || coopDepth || hook.colony !== this) return original.apply(this, args);
      // Both ends run the JSON copy, so an argument that does not survive JSON behaves the same on each.
      const sent = JSON.parse(JSON.stringify(args));
      return hook.command(name, sent, given => coopInside(() => original.apply(this, given)));
    };
  }
}

function coopSetHook(session) { coopHook = session; }

// FNV-1a over the save text: cheap enough to run on a 60 KB save every few seconds.
function coopHash(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function coopRefused(result) {
  return result === false || result === null || result === undefined || result?.ok === false;
}

class CoopHost {
  // `now()` gives milliseconds (performance.now in the page, a fake clock in tests).
  constructor({ colony, now, name = "Host" }) {
    this.colony = colony;
    this.now = now;
    this.peers = new Map(); // id -> { send, player }
    this.players = [{ id: "p0", name, color: COOP_COLORS[0], host: true }];
    this.looks = new Map();
    this.next = 1;
    this.sentTick = -1;
    this.sentRate = null;
    this.tickAt = -Infinity;
    this.sumAt = now();
    this.onChange = null;
  }

  full() { return this.players.length >= COOP_MAX_PLAYERS; }

  // A new guest: returns its player, or null when the game is full. `send(message)` reaches that guest.
  add(send) {
    if (this.full()) {
      send({ type: "full" });
      return null;
    }
    const used = new Set(this.players.map(player => player.color));
    const player = { id: `p${this.next}`, name: `Player ${this.players.length + 1}`, color: COOP_COLORS.find(color => !used.has(color)) ?? COOP_COLORS[0] };
    this.next++;
    this.players.push(player);
    this.peers.set(player.id, { send, player });
    send({ type: "welcome", you: player, players: this.players, ...this.snapshot() });
    this.roster();
    return player;
  }

  remove(id) {
    if (!this.peers.delete(id)) return;
    this.players = this.players.filter(player => player.id !== id);
    this.looks.delete(id);
    this.broadcast({ type: "gone", id });
    this.roster();
  }

  snapshot() {
    return { tick: this.colony.tick, save: this.colony.exportSave() };
  }

  roster() {
    this.broadcast({ type: "roster", players: this.players });
    this.onChange?.();
  }

  broadcast(message, except = null) {
    for (const [id, peer] of this.peers) if (id !== except) peer.send(message);
  }

  // The hook: the host's own command, or a guest's it accepted. Runs it, then tells every guest.
  command(name, args, run) {
    const tick = this.colony.tick;
    const result = run(args);
    this.broadcast({ type: "cmd", tick, name, args });
    return result;
  }

  // The page swapped in another colony (new colony, import): every guest reloads.
  replaced(colony) {
    this.colony = colony;
    this.broadcast({ type: "snap", ...this.snapshot() });
  }

  receive(id, message) {
    const peer = this.peers.get(id);
    if (!peer || !message || typeof message !== "object") return;
    if (message.type === "ask") this.ask(peer, message);
    else if (message.type === "look") {
      const look = { ...message, from: id };
      this.looks.set(id, look);
      this.broadcast(look, id);
    } else if (message.type === "resync") peer.send({ type: "snap", ...this.snapshot() });
  }

  ask(peer, { name, args }) {
    if (!Object.hasOwn(COOP_COMMANDS, name) || !Array.isArray(args)) return;
    let result;
    try {
      result = this.colony[name](...args);
    } catch (error) {
      result = { ok: false, reason: error.message };
    }
    if (COOP_COMMANDS[name] !== "pace" && coopRefused(result)) {
      peer.send({ type: "refused", name, reason: result?.reason ?? "" });
    }
  }

  // Called every frame with the speed the host plays at (0 when paused).
  pulse(rate) {
    const now = this.now();
    const tick = this.colony.tick;
    if ((tick !== this.sentTick || rate !== this.sentRate) && now - this.tickAt >= COOP_TICK_EVERY_MS) {
      this.broadcast({ type: "t", tick, rate });
      this.sentTick = tick;
      this.sentRate = rate;
      this.tickAt = now;
    }
    if (now - this.sumAt >= COOP_SUM_EVERY_MS) {
      this.sumAt = now;
      if (this.peers.size) this.broadcast({ type: "sum", tick, hash: coopHash(this.colony.exportSave()) });
    }
  }

  look(message) {
    const look = { ...message, type: "look", from: "p0" };
    this.looks.set("p0", look);
    this.broadcast(look);
  }
}

class CoopGuest {
  // `load(save)` builds a colony from save text; `shown(colony)` puts it on screen; `stepped(colony)` runs
  // after each tick (the page's observer ledgers); `send(message)` reaches the host.
  constructor({ load, shown, stepped = null, send }) {
    Object.assign(this, { load, shown, stepped, send });
    this.colony = null;
    this.you = null;
    this.players = [];
    this.looks = new Map();
    this.queue = []; // cmd and sum messages, in the order the host sent them
    this.target = 0;
    this.rate = 1;
    this.due = 0;
    this.waiting = false; // asked for a snapshot
    this.resyncs = 0;
    this.full = false;
    this.onChange = null;
    this.onRefused = null;
  }

  receive(message) {
    if (!message || typeof message !== "object") return;
    switch (message.type) {
      case "welcome": this.you = message.you; this.players = message.players; this.restore(message); break;
      case "snap": this.restore(message); break;
      case "t": this.target = Math.max(this.target, message.tick); this.rate = message.rate; break;
      case "cmd": case "sum": if (!this.waiting) this.queue.push(message); break;
      case "roster": this.players = message.players; this.onChange?.(); break;
      case "look": this.looks.set(message.from, message); break;
      case "gone": this.looks.delete(message.id); break;
      case "refused": this.onRefused?.(message); break;
      case "full": this.full = true; this.onChange?.(); break;
      default: break;
    }
  }

  restore({ tick, save }) {
    const colony = this.load(save);
    if (colony.tick !== tick) throw new Error(`Snapshot tick ${colony.tick} is not ${tick}.`);
    this.colony = colony;
    this.queue = [];
    this.target = tick;
    this.due = 0;
    this.waiting = false;
    this.shown(colony);
    this.onChange?.();
  }

  resync() {
    if (this.waiting) return;
    this.waiting = true;
    this.resyncs++;
    this.queue = [];
    this.send({ type: "resync" });
  }

  // Apply everything the host did at the current tick, in order. False when the copy is out of step.
  settle() {
    while (this.queue.length && this.queue[0].tick <= this.colony.tick) {
      const message = this.queue.shift();
      if (message.tick < this.colony.tick) return false;
      if (message.type === "sum") {
        if (coopHash(this.colony.exportSave()) !== message.hash) return false;
      } else {
        try {
          coopInside(() => this.colony[message.name](...message.args));
        } catch {
          return false;
        }
      }
    }
    return true;
  }

  // Stands in for ColonyFrameClock.advance: follows the host's ticks at its speed, a little faster when
  // behind, and never past the last tick the host announced.
  pump(elapsedMs) {
    if (!this.colony || this.waiting) return false;
    const behind = this.target - this.colony.tick;
    if (behind > COOP_MAX_BEHIND) {
      this.resync();
      return true;
    }
    this.due += elapsedMs * coopTicksPerSecond() * this.rate / 1000;
    let steps = Math.floor(this.due);
    this.due -= steps;
    if (this.rate === 0) steps = behind; // the host paused: finish its last ticks now
    else if (behind > steps + 2) steps += Math.ceil((behind - steps) / 8);
    steps = Math.min(steps, behind, COOP_STEPS_PER_FRAME);
    if (!this.settle()) { this.resync(); return false; }
    for (let i = 0; i < steps; i++) {
      this.colony.step();
      this.stepped?.(this.colony);
      if (!this.settle()) { this.resync(); return false; }
    }
    // Time spent waiting on the host is not banked, or the guest would rush ahead later.
    if (this.colony.tick >= this.target) this.due = Math.min(this.due, 1);
    return behind > COOP_STEPS_PER_FRAME * 4;
  }

  // The hook: a guest's command goes to the host; the page gets a stand-in answer meanwhile.
  command(name, args) {
    this.send({ type: "ask", name, args });
    const kind = COOP_COMMANDS[name];
    return kind === "result" ? { ok: true, pending: true } : kind === "pace" ? this.colony.pace : true;
  }

  look(message) {
    this.send({ ...message, type: "look" });
  }
}

if (typeof module !== "undefined") {
  module.exports = { COOP_COMMANDS, COOP_COLORS, COOP_MAX_PLAYERS, installCoopHook, coopSetHook, coopHash, CoopHost, CoopGuest };
}
