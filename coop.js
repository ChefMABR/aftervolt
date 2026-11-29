"use strict";

// Live co-op, the page side (display only): the Co-op button and its panel, hosting and joining, and every
// other player's cursor, hover and selection drawn over the map in their colour. Loaded after world.js (and
// before pixi-renderer.js, which must load last), it reaches world.js through its globals (colony, frameClock, replaceColony, camera...)
// and changes no HUD file. The sync rules are in coop-sync.js, the browser-to-browser link in coop-link.js.
// A friend joins with the host's link (?join=<id>); their own saved colony stays untouched and comes back
// when they leave.

const COOP_LOOK_EVERY_MS = 50;
const COOP_PLAY_URL = "https://aftervolt-5ma3.vercel.app/"; // a page opened from a file has no link to share

function startCoop({ document, location, history, brokerUrl }) {
  installCoopHook(FrontierColony.prototype);
  const pageReplace = replaceColony;
  const fresh = () => ({ mode: "solo", session: null, broker: null, peer: null, peers: new Map(), own: null, link: "", at: null, lookSent: "", lookAt: 0, timer: null });
  let state = fresh();
  let replacing = false;
  let leaving = false;
  let noteTimer = null;

  // The button, the player chips and the panel, at the end of the header controls.
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const players = el("span", { className: "coop-players" });
  const toggle = el("button", { type: "button", id: "coop-toggle", textContent: "Co-op" });
  const status = el("p", { className: "coop-status", id: "coop-status" });
  status.setAttribute("role", "status");
  const linkBox = el("input", { readOnly: true, id: "coop-link" });
  linkBox.setAttribute("aria-label", "Invite link");
  const share = el("button", { type: "button", id: "coop-share", textContent: globalThis.navigator?.share ? "Share" : "Copy" });
  const linkRow = el("div", { className: "coop-row", hidden: true }, linkBox, share);
  const hostButton = el("button", { type: "button", id: "coop-host", textContent: "Host" });
  const leaveButton = el("button", { type: "button", id: "coop-leave", textContent: "Leave", hidden: true });
  const panel = el("div", { className: "coop-panel", id: "coop-panel", hidden: true }, status, linkRow, el("div", { className: "coop-row" }, hostButton, leaveButton));
  const note = el("p", { className: "coop-note", hidden: true });
  note.setAttribute("role", "status");
  const root = el("div", { className: "coop", id: "coop" }, players, toggle, panel, note);
  toggle.setAttribute("aria-controls", "coop-panel");
  toggle.setAttribute("aria-expanded", "false");
  document.querySelector("header .controls")?.append(root);

  const layer = el("canvas", { className: "coop-layer" });
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  const pen = layer.getContext("2d");

  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
  };
  hostButton.onclick = () => host();
  leaveButton.onclick = () => leave();
  share.onclick = async () => {
    try {
      if (globalThis.navigator?.share) await navigator.share({ title: "Aftervolt", url: state.link });
      else { await navigator.clipboard.writeText(state.link); flash("Link copied."); }
    } catch { linkBox.select(); }
  };

  function flash(text) {
    note.textContent = text;
    note.hidden = !text;
    clearTimeout(noteTimer);
    if (text) noteTimer = setTimeout(() => { note.hidden = true; }, 4000);
  }

  function myId() {
    return state.mode === "host" ? "p0" : state.session?.you?.id ?? null;
  }

  function paint() {
    const live = state.mode === "host" || state.mode === "guest";
    status.textContent = state.mode === "host" ? (state.session.players.length > 1 ? "Hosting" : "Hosting. Send the link.")
      : state.mode === "guest" ? "Joined" : state.mode === "connecting" ? "Connecting…" : status.dataset.error ?? "";
    linkRow.hidden = state.mode !== "host";
    linkBox.value = state.link;
    hostButton.hidden = state.mode !== "solo";
    leaveButton.hidden = state.mode === "solo";
    leaveButton.textContent = state.mode === "host" ? "Stop" : "Leave";
    players.replaceChildren(...(live ? state.session.players : []).map(player => {
      const chip = el("span", { className: "coop-chip", textContent: player.id === myId() ? `${player.name} (you)` : player.name });
      chip.style.setProperty("--chip", player.color);
      return chip;
    }));
    toggle.classList.toggle("coop-on", live);
  }

  function fail(text) {
    status.dataset.error = text;
    leave();
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  }

  async function host() {
    delete status.dataset.error;
    const id = `aftervolt-${coopRandom(8)}`;
    state.mode = "connecting";
    paint();
    const broker = new CoopBroker({ id, url: brokerUrl, onSignal: hostSignal, onClose: () => flash("Lost the broker: friends in the game stay, new ones cannot join.") });
    state.broker = broker;
    try {
      await broker.open();
    } catch (error) {
      fail(error.message);
      return;
    }
    if (state.broker !== broker) return;
    const session = new CoopHost({ colony, now: () => performance.now(), name: "Host" });
    session.onChange = paint;
    state.session = session;
    state.mode = "host";
    const base = /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}` : COOP_PLAY_URL;
    state.link = `${base}?join=${encodeURIComponent(id)}`;
    coopSetHook(session);
    paint();
  }

  function hostSignal(message) {
    const known = state.peers.get(message.src);
    if (message.type !== "OFFER") {
      known?.signal(message).catch(() => known.close());
      return;
    }
    known?.close();
    const peer = new CoopPeer({
      remote: message.src, broker: state.broker, connectionId: message.payload?.connectionId,
      onOpen: opened => {
        if (state.mode !== "host") return opened.close();
        opened.player = state.session.add(sent => opened.send(sent));
        if (!opened.player) setTimeout(() => opened.close(), 1000);
        paint();
      },
      onMessage: (received, from) => { if (from.player && state.mode === "host") state.session.receive(from.player.id, received); },
      onClose: closed => {
        if (state.peers.get(closed.remote) === closed) state.peers.delete(closed.remote);
        if (closed.player && state.mode === "host") state.session.remove(closed.player.id);
        paint();
      },
    });
    state.peers.set(message.src, peer);
    peer.answer(message.payload).catch(() => peer.close());
  }

  async function join(hostId) {
    delete status.dataset.error;
    state.mode = "connecting";
    paint();
    const broker = new CoopBroker({ id: `aftervolt-${coopRandom(10)}`, url: brokerUrl, onSignal: message => state.peer?.signal(message).catch(() => {}) });
    state.broker = broker;
    try {
      await broker.open();
    } catch (error) {
      fail(error.message);
      return;
    }
    if (state.broker !== broker) return;
    const guest = new CoopGuest({
      load: text => Colony.fromSave(text), shown: showHost, stepped: stepped => frameClock.onStep?.(stepped),
      send: message => state.peer?.send(message),
    });
    guest.onChange = () => { if (guest.full) fail("That game is full."); else paint(); };
    guest.onRefused = message => flash(message.reason || "The host could not do that.");
    state.session = guest;
    state.peer = new CoopPeer({
      remote: hostId, broker,
      onMessage: message => {
        try { guest.receive(message); } catch (error) { fail(`Could not load the host's colony. ${error.message}`); }
      },
      onClose: () => { if (state.mode === "guest") { leave(); flash("The host left."); } else if (state.mode === "connecting") fail("Could not reach the host."); },
    });
    state.timer = setTimeout(() => { if (state.mode === "connecting") fail("Could not reach the host."); }, 25000);
    state.peer.call().catch(() => fail("Could not reach the host."));
  }

  // The host's colony on this screen. The first time, park this browser's own colony and its autosave.
  function showHost(hostColony) {
    const first = state.mode !== "guest";
    if (first) {
      clearTimeout(state.timer);
      state.own = colony;
      state.mode = "guest";
      gameReady = false; // world.js: no autosave of the host's colony over this browser's own
      frameClock.advance = elapsed => state.session.pump(elapsed);
      speedControl.disabled = true;
      state.broker?.close();
      state.broker = null;
    }
    const keep = first ? null : { ...camera };
    replacing = true;
    try { pageReplace(hostColony); } finally { replacing = false; }
    if (keep) { Object.assign(camera, keep); render(); }
    coopSetHook(state.session);
    paint();
  }

  function leave() {
    if (leaving) return;
    leaving = true;
    const { mode, own } = state;
    coopSetHook(null);
    clearTimeout(state.timer);
    state.broker?.close();
    state.peer?.close();
    for (const peer of state.peers.values()) peer.close();
    state = fresh();
    if (mode === "guest") {
      delete frameClock.advance;
      speedControl.disabled = false;
      replacing = true;
      try { if (own) pageReplace(own); } finally { replacing = false; }
      gameReady = true;
    }
    const params = new URLSearchParams(location.search);
    if (params.has("join")) {
      params.delete("join");
      const query = params.toString();
      history?.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    }
    pen.clearRect(0, 0, layer.width, layer.height);
    leaving = false;
    paint();
  }

  // A colony the page swaps in itself: the host sends it to every guest; a guest who starts their own
  // colony (New colony, Restart, Import) leaves the game first.
  globalThis.replaceColony = replacement => {
    if (!replacing && state.mode === "guest") leave();
    pageReplace(replacement);
    if (state.mode === "host") {
      state.session.replaced(replacement);
      coopSetHook(state.session);
    }
  };

  // What this player is pointing at: the map tile under the pointer, the hovered and selected site, and
  // the blueprint ghost while placing one.
  canvas.addEventListener("pointermove", event => { state.at = unproject(...mapPoint(pointerPosition(event))); });
  canvas.addEventListener("pointerleave", () => { state.at = null; });

  function lookNow() {
    const selection = dockView === "site" && frontierSite !== "resources" ? frontierSite
      : dockView === "crew" && crewSelected ? `worker-${selected}` : null;
    const ghost = typeof build !== "undefined" && build.kind && build.tile
      ? { kind: build.kind, tile: build.tile, orientation: build.orientation, ok: Boolean(build.fit?.ok) } : null;
    return { at: state.at && state.at.map(value => Math.round(value * 100) / 100), hover: hoveredSite?.key ?? null, sel: selection, ghost };
  }

  function sendLook(now) {
    if (now - state.lookAt < COOP_LOOK_EVERY_MS) return;
    const look = lookNow();
    const text = JSON.stringify(look);
    if (text === state.lookSent) return;
    state.lookSent = text;
    state.lookAt = now;
    state.session.look(look);
  }

  function colourOf(id) {
    return state.session.players.find(player => player.id === id)?.color ?? COOP_COLORS[0];
  }

  function nameOf(id) {
    return state.session.players.find(player => player.id === id)?.name ?? "";
  }

  const toScreen = (x, y, z = 0) => screenPoint(iso(x, y, z));

  function siteOutline(key) {
    if (key.startsWith("worker-")) return null;
    const entry = frontierSites().find(([siteKey]) => siteKey === key);
    if (!entry) return null;
    const [, site, width, depth, height] = entry;
    const { x, y, w, d } = key.startsWith("pole-") ? { x: site.tile[0] + 0.2, y: site.tile[1] + 0.2, w: 0.6, d: 0.6 } : structureFrame(site, width, depth).box;
    return [toScreen(x, y, height), toScreen(x + w, y, height), toScreen(x + w, y, 0), toScreen(x + w, y + d, 0), toScreen(x, y + d, 0), toScreen(x, y + d, height)];
  }

  function path(points) {
    pen.beginPath();
    points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    pen.closePath();
  }

  function outline(key, color, chosen) {
    if (key.startsWith("worker-")) {
      const worker = colony.workers[Number(key.slice(7))];
      if (!worker || colony.workerAway(worker)) return;
      const [x, y] = toScreen(...drawnPosition(worker), 13);
      pen.beginPath();
      pen.arc(x, y, Math.max(9, 15 * camera.zoom), 0, Math.PI * 2);
    } else {
      const points = siteOutline(key);
      if (!points) return;
      path(points);
    }
    pen.setLineDash(chosen ? [] : [5, 4]);
    pen.lineWidth = chosen ? 2.5 : 1.5;
    pen.strokeStyle = color;
    pen.stroke();
    if (chosen) {
      pen.globalAlpha = 0.14;
      pen.fillStyle = color;
      pen.fill();
      pen.globalAlpha = 1;
    }
    pen.setLineDash([]);
  }

  function ghostOutline(ghost, color) {
    const tiles = colony.blueprintFootprint({ kind: ghost.kind, tile: ghost.tile, orientation: ghost.orientation });
    if (!tiles?.length) return;
    const xs = tiles.map(([x]) => x);
    const ys = tiles.map(([, y]) => y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
    path([toScreen(x0, y0), toScreen(x1, y0), toScreen(x1, y1), toScreen(x0, y1)]);
    pen.globalAlpha = ghost.ok ? 0.22 : 0.1;
    pen.fillStyle = color;
    pen.fill();
    pen.globalAlpha = 1;
    pen.setLineDash([3, 3]);
    pen.lineWidth = 1.5;
    pen.strokeStyle = color;
    pen.stroke();
    pen.setLineDash([]);
  }

  function cursor([tx, ty], color, name) {
    const [x, y] = toScreen(tx, ty);
    const arrow = [[0, 0], [0, 17], [4.6, 12.8], [7.6, 19.6], [10.4, 18.4], [7.4, 11.8], [13, 11.8]];
    path(arrow.map(([ax, ay]) => [x + ax, y + ay]));
    pen.fillStyle = color;
    pen.fill();
    pen.lineWidth = 1.2;
    pen.strokeStyle = "#0b1116";
    pen.stroke();
    pen.font = "600 11px system-ui, sans-serif";
    const width = pen.measureText(name).width + 10;
    pen.fillStyle = color;
    pen.beginPath();
    pen.roundRect(x + 12, y + 17, width, 16, 4);
    pen.fill();
    pen.fillStyle = "#0b1116";
    pen.fillText(name, x + 17, y + 29);
  }

  function drawLooks() {
    layer.style.left = `${canvas.offsetLeft}px`;
    layer.style.top = `${canvas.offsetTop}px`;
    layer.style.width = `${canvas.offsetWidth}px`;
    layer.style.height = `${canvas.offsetHeight}px`;
    if (layer.width !== canvas.width || layer.height !== canvas.height) [layer.width, layer.height] = [canvas.width, canvas.height];
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, layer.width, layer.height);
    pen.setTransform(layer.width / canvas.viewW, 0, 0, layer.height / canvas.viewH, 0, 0);
    const me = myId();
    for (const look of state.session.looks.values()) {
      if (look.from === me) continue;
      const color = colourOf(look.from);
      try {
        if (look.ghost) ghostOutline(look.ghost, color);
        if (look.sel) outline(look.sel, color, true);
        if (look.hover && look.hover !== look.sel) outline(look.hover, color, false);
        if (look.at) cursor(look.at, color, nameOf(look.from));
      } catch { /* a site that is gone on this frame draws nothing */ }
    }
  }

  function loop(now) {
    if (state.mode === "host") {
      state.session.pulse(paused || document.hidden || setupDialog.open ? 0 : speed);
    }
    if (state.mode === "host" || (state.mode === "guest" && state.session.colony)) {
      sendLook(now);
      drawLooks();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  paint();
  const joinId = new URLSearchParams(location.search).get("join");
  if (joinId && /^[A-Za-z0-9-]{4,64}$/.test(joinId)) join(joinId);

  return { state: () => state, host, join, leave };
}

if (typeof window !== "undefined" && typeof RTCPeerConnection === "function" && typeof WebSocket === "function") {
  const brokerOverride = new URLSearchParams(location.search).get("broker");
  globalThis.aftervoltCoop = startCoop({ document, location, history, brokerUrl: brokerOverride?.startsWith("ws://localhost:") ? brokerOverride : COOP_BROKER });
}
