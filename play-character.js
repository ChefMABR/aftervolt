"use strict";

// THROWAWAY PROTOTYPE (not for main): play as a character with ?play=character.
// Walk the camp (WASD or arrows, or tap to walk), open a station or the stockpile to see what is
// cooking and move items in and out, carry a bag, hire a worker and give workers orders.
// Saving is off in this mode, so the normal game and its saves are untouched.
(() => {
  if (new URLSearchParams(location.search).get("play") !== "character") return;

  // ---- Saving off -------------------------------------------------------------------------
  gameReady = false; // world.js writeAutosave() returns early while this is false
  for (const id of ["export-save", "import-save", "load-autosave", "clear-autosave", "new-colony", "restart-colony"]) {
    const button = byId(id);
    if (button) button.disabled = true;
  }

  // ---- Start a little way in, so the pit and furnace stand ----------------------------------
  const startDays = 1.3;
  if (!colony.workers.some(worker => worker.playHired) && colony.tick < startDays * colony.dayTicks() * 60) {
    const target = startDays * colony.dayTicks() * 60;
    while (colony.tick < target) colony.step();
  }

  const BAG_CAP = 40;
  const REACH = 1.7; // hand reach: gathering
  const MOUSE_REACH = 10; // open a station or stockpile from this far with the mouse, like Factorio
  const SPEED = 4.2; // tiles a second
  const HIRE_COST = { Wood: 6 };
  const HAND_KINDS = ["charcoal", "furnace", "kiln", "glassworks", "salvage", "joinery", "press"];
  const GATHER_ITEMS = ["Wood", "Stone", "Ore", "Clay", "Berries", "Sand", "Reeds", "Scrap"];
  const GATHER_SECONDS = 0.7;
  const ORDERS = [
    { id: null, label: "Free", icon: null },
    { id: "Wood", label: "Cut wood", icon: "Wood" },
    { id: "Stone", label: "Dig stone", icon: "Stone" },
    { id: "Ore", label: "Mine ore", icon: "Ore" },
    { id: "stations", label: "Run stations", icon: "Alloy" },
    { id: "farm", label: "Farm", icon: "Crops" },
  ];
  const HIRE_NAMES = ["Wren", "Pike", "Bram", "Sorrel", "Juno", "Fenn", "Odile", "Cass", "Rook", "Mira"];
  const HIRE_COLORS = ["#d9a441", "#7fb3a8", "#c9785f", "#9e8fd1", "#b5c46e", "#e08fb0"];

  const player = { x: 0, y: 0, facing: "south", moving: false, path: [], bag: {}, gathering: null, openOnArrive: null };
  const orders = new Map(); // worker name -> order id
  const handRuns = {}; // machine kind -> { work } for batches the player loaded

  // ---- Helpers ----------------------------------------------------------------------------
  let blocked = null;
  let blockedRevision = -1;
  function blockedNow() {
    if (blockedRevision !== colony.navigationRevision || !blocked) {
      blocked = colony.blockedTiles();
      blockedRevision = colony.navigationRevision;
    }
    return blocked;
  }
  const walkable = (x, y) => colony.walkable([Math.floor(x), Math.floor(y)], undefined, blockedNow());
  const bagCount = () => Object.values(player.bag).reduce((sum, count) => sum + count, 0);
  const bagAdd = (item, count) => { player.bag[item] = (player.bag[item] ?? 0) + count; if (!player.bag[item]) delete player.bag[item]; };
  const icon = (item, px = 30) => (typeof itemIconHtml === "function" ? itemIconHtml(item, px) : "") || `<b>${item.slice(0, 2)}</b>`;
  const label = item => item;

  function placePlayer() {
    const [cx, cy] = colony.pile()?.entrance ?? colony.map.camp;
    for (let r = 0; r < 8; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (walkable(cx + dx, cy + dy)) { player.x = cx + dx + 0.5; player.y = cy + dy + 0.5; return; }
      }
    }
    player.x = cx + 0.5; player.y = cy + 0.5;
  }
  placePlayer();

  // Things you can open: stockpiles, hand-run stations, deposits.
  function things() {
    const list = [];
    for (const pile of colony.piles()) if (pile.inventory) list.push({ type: "pile", id: pile.id, at: pile.entrance, name: "Stockpile" });
    for (const kind of HAND_KINDS) {
      const site = colony.industry[kind];
      if (site?.status === "commissioned") list.push({ type: "machine", id: kind, at: site.entrance, name: INDUSTRY[kind].label, site });
    }
    for (const node of colony.nodes) {
      if (GATHER_ITEMS.includes(node.item) && node.remaining > 0 && (!colony.tileKnown || colony.tileKnown(node.tile)))
        list.push({ type: "node", id: node.id, at: node.tile, name: node.item, node });
    }
    return list;
  }
  const distanceTo = thing => Math.hypot(thing.at[0] + 0.5 - player.x, thing.at[1] + 0.5 - player.y);
  function nearest() {
    let best = null;
    for (const thing of things()) {
      const d = distanceTo(thing);
      if (d <= REACH && (!best || d < best.d)) best = { thing, d };
    }
    return best?.thing ?? null;
  }
  function thingAtTile(tx, ty) {
    for (const pile of colony.piles()) {
      const [px, py] = pile.tile;
      if (pile.inventory && (tx >= px && tx < px + STOCKPILE_SIZE && ty >= py && ty < py + STOCKPILE_SIZE || frontierSameTile(pile.entrance, [tx, ty])))
        return things().find(thing => thing.type === "pile" && thing.id === pile.id);
    }
    for (const kind of HAND_KINDS) {
      const site = colony.industry[kind];
      if (site?.status === "commissioned" && (frontierSameTile(site.entrance, [tx, ty])
        || tx >= site.tile[0] && tx < site.tile[0] + 2 && ty >= site.tile[1] && ty < site.tile[1] + 2))
        return things().find(thing => thing.type === "machine" && thing.id === kind);
    }
    return things().find(thing => thing.type === "node" && frontierSameTile(thing.at, [tx, ty])) ?? null;
  }

  // ---- Machines run by themselves once the player loads them (like a Factorio furnace) ------
  function handTick() {
    for (const kind of HAND_KINDS) {
      const site = colony.industry[kind];
      const run = handRuns[kind];
      if (!site || site.status !== "commissioned" || !run) continue;
      const recipe = INDUSTRY[kind];
      if (run.work === null) {
        const per = colony.industryBatchNeed(kind);
        const operator = colony.industryOperator(kind);
        if (operator?.job.started || site.input < per || site.fuel < recipe.fuel
          || site.output + industryBatchOut(kind) > industryOutputCap(kind)) continue;
        site.input -= per;
        site.fuel -= recipe.fuel;
        run.work = 0;
      }
      run.work++;
      if (run.work >= colony.workTicks(recipe.work)) {
        site.output += industryBatchOut(kind);
        run.work = null;
      }
    }
  }
  const baseOnStep = frameClock.onStep;
  frameClock.onStep = stepped => { baseOnStep?.(stepped); handTick(); };

  function machineProgress(kind) {
    const operator = colony.industryOperator(kind);
    const ticks = colony.workTicks(INDUSTRY[kind].work);
    if (operator?.job.started) return { share: Math.min(1, operator.job.work / ticks), by: operator.name };
    if (handRuns[kind]?.work != null) return { share: handRuns[kind].work / ticks, by: null };
    return null;
  }

  // ---- Worker orders ----------------------------------------------------------------------
  const baseDecide = FrontierColony.prototype.decide;
  FrontierColony.prototype.decide = function (worker) {
    const order = this === colony ? orders.get(worker.name) : null;
    if (order && worker.energy >= 48 && runOrder(this, worker, order)) return;
    return baseDecide.call(this, worker);
  };
  function runOrder(c, worker, order) {
    if (["Wood", "Stone", "Ore"].includes(order)) {
      const pile = c.piles().find(entry => entry.inventory && c.stockpileFree(entry.id) > 0);
      return Boolean(pile) && c.chooseGather(worker, order, Math.min(4, c.stockpileFree(pile.id)), "storage", pile);
    }
    if (order === "stations") return c.chooseIndustryWork(worker, c.foodReserve());
    if (order === "farm") return Boolean(c.farm) && c.chooseFarmWork(worker);
    return false;
  }

  function hireCostShort() {
    const pile = colony.pile();
    return Object.entries(HIRE_COST).some(([item, count]) => (player.bag[item] ?? 0) + (pile?.inventory?.[item] ?? 0) < count);
  }
  function hire() {
    if (hireCostShort()) { flash("Need 6 wood"); return; }
    const pile = colony.pile();
    for (const [item, count] of Object.entries(HIRE_COST)) {
      const fromBag = Math.min(count, player.bag[item] ?? 0);
      bagAdd(item, -fromBag);
      pile.inventory[item] -= count - fromBag;
    }
    const taken = new Set(colony.workers.map(worker => worker.name));
    const name = HIRE_NAMES.find(entry => !taken.has(entry)) ?? `Hand ${colony.workers.length + 1}`;
    const [x, y] = [Math.floor(player.x), Math.floor(player.y)];
    const cargo = { ...frontierCounts(), Tools: 1 };
    colony.workers.push({ name, color: HIRE_COLORS[colony.workers.length % HIRE_COLORS.length], tile: [x, y], x: x + 0.5, y: y + 0.5,
      energy: 80, meals: 0, job: null, nextTile: null, facing: "south", cargo, playHired: true, ...(colony.skillsOn?.() ? { skills: {} } : {}) });
    colony.moraleRecords?.();
    colony.cache.clear();
    syncCrewRows();
    refresh();
    openWorker(colony.workers.length - 1);
  }

  // ---- Movement ---------------------------------------------------------------------------
  const keys = new Set();
  const typing = target => target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA");
  addEventListener("keydown", event => {
    if (typing(event.target)) return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      keys.add(key);
      player.path = [];
      player.openOnArrive = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (key === "e") {
      if (panel.dataset.open) closePanel(); else useNearest();
      event.preventDefault();
    } else if (key === "escape") closePanel();
  }, true);
  addEventListener("keyup", event => keys.delete(event.key.toLowerCase()), true);
  addEventListener("blur", () => keys.clear());

  function keyVector() {
    // Screen up/down/left/right on the isometric map, in tile steps.
    let sx = 0, sy = 0;
    if (keys.has("w") || keys.has("arrowup")) sy -= 1;
    if (keys.has("s") || keys.has("arrowdown")) sy += 1;
    if (keys.has("a") || keys.has("arrowleft")) sx -= 1;
    if (keys.has("d") || keys.has("arrowright")) sx += 1;
    if (!sx && !sy) return null;
    // screen x = x - y, screen y = (x + y) / 2 (roughly); invert to tile space and normalise
    let dx = sx + sy, dy = sy - sx;
    const length = Math.hypot(dx, dy);
    return [dx / length, dy / length];
  }

  function stepToward(dx, dy, distance) {
    const nx = player.x + dx * distance, ny = player.y + dy * distance;
    if (walkable(nx, ny)) { player.x = nx; player.y = ny; return true; }
    if (dx && walkable(nx, player.y)) { player.x = nx; return true; }
    if (dy && walkable(player.x, ny)) { player.y = ny; return true; }
    return false;
  }
  const faceFrom = (dx, dy) => Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "east" : "west") : (dy > 0 ? "south" : "north");

  function walkTo(tx, ty, then = null) {
    const from = [Math.floor(player.x), Math.floor(player.y)];
    const route = colony.route(from, [tx, ty], undefined, false);
    if (!route) { flash("Can't get there"); return; }
    player.path = route.map(([x, y]) => [x + 0.5, y + 0.5]);
    player.openOnArrive = then;
  }

  let lastTime = performance.now();
  let gatherAt = 0;
  function update(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    const vector = keyVector();
    player.moving = false;
    if (vector) {
      player.moving = stepToward(vector[0], vector[1], SPEED * dt);
      player.facing = faceFrom(...vector);
    } else if (player.path.length) {
      const [px, py] = player.path[0];
      const dx = px - player.x, dy = py - player.y;
      const d = Math.hypot(dx, dy);
      const move = SPEED * dt;
      if (d <= move) { player.x = px; player.y = py; player.path.shift(); } else { player.x += dx / d * move; player.y += dy / d * move; }
      player.moving = true;
      if (d > 0.01) player.facing = faceFrom(dx, dy);
      const target = player.openOnArrive;
      if (target && distanceTo(target) <= (target.type === "node" ? REACH - 0.2 : MOUSE_REACH)) {
        player.path = [];
        player.openOnArrive = null;
        openThing(target);
        if (target.type === "node") startGather(target.node);
      }
    }
    if (player.moving) player.gathering = null;
    if (open && open.type !== "worker" && distanceTo(open) > (open.type === "node" ? REACH + 0.6 : MOUSE_REACH + 1)) closePanel();
    // Gathering by hand
    if (player.gathering && now >= gatherAt) {
      const node = player.gathering;
      if (node.remaining - colony.nodeClaims(node) <= 0 || bagCount() >= BAG_CAP) {
        player.gathering = null;
        flash(bagCount() >= BAG_CAP ? "Bag full" : "Nothing left");
      } else {
        node.remaining--;
        bagAdd(node.item, 1);
        gatherAt = now + GATHER_SECONDS * 1000;
      }
      drawPanel();
    }
    followCamera(dt);
    if (paused || document.hidden) render();
    refreshDock();
    if (open && now - lastPanelDraw > 200) drawPanel();
    requestAnimationFrame(update);
  }

  // ---- Camera: follows you; drag (or zoom) to look around, it eases back once you move ----
  let follow = true;
  let lastCamera = null;
  function followCamera(dt) {
    if (lastCamera && (Math.abs(camera.x - lastCamera[0]) > 0.5 || Math.abs(camera.y - lastCamera[1]) > 0.5 || camera.zoom !== lastCamera[2])) follow = false;
    if (player.moving) follow = true;
    if (follow) {
      const [tx, ty0] = iso(player.x, player.y);
      const ty = ty0 + (open && phone() ? canvas.viewH * 0.16 / camera.zoom : 0); // keep yourself above the window
      const ease = Math.min(1, dt * 10);
      camera.x += (tx - camera.x) * ease;
      camera.y += (ty - camera.y) * ease;
    }
    lastCamera = [camera.x, camera.y, camera.zoom];
  }
  const phone = () => matchMedia("(pointer:coarse)").matches || innerWidth < 700;

  // ---- Mouse: hover shows what is under the cursor, while you walk ---------------------------
  let hover = null;
  canvas.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse") return;
    const [x, y] = mapPoint(pointerPosition(event));
    const worker = workerAt(x, y, 17);
    const [tx, ty] = unproject(x, y).map(Math.floor);
    hover = worker !== null ? { type: "worker", index: worker } : thingAtTile(tx, ty);
    canvas.style.cursor = hover ? "pointer" : "";
  });
  canvas.addEventListener("pointerleave", () => { hover = null; canvas.style.cursor = ""; });
  function workerAt(x, y, radius) {
    const hit = colony.workers.map((worker, index) => {
      const [sx, sy] = iso(...drawnPosition(worker), 13);
      return { index, distance: Math.hypot(x - sx, y - sy) };
    }).sort((a, b) => a.distance - b.distance)[0];
    return hit && hit.distance < radius ? hit.index : null;
  }
  function footprint(thing) {
    if (thing.type === "machine") return [...colony.industry[thing.id].tile, 2, 2];
    if (thing.type === "pile") return [...colony.pile(thing.id).tile, STOCKPILE_SIZE, STOCKPILE_SIZE];
    return [...thing.at, 1, 1];
  }
  function drawHover() {
    if (!hover) return;
    ctx.lineWidth = 2;
    if (hover.type === "worker") {
      const worker = colony.workers[hover.index];
      if (!worker) return;
      const [sx, sy] = iso(...drawnPosition(worker));
      ctx.strokeStyle = "#ecc97f";
      ctx.beginPath(); ctx.ellipse(sx, sy + 2, 16, 8, 0, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    const fresh = thingAtTile(...hover.at);
    if (!fresh) { hover = null; return; }
    const [x, y, w, h] = footprint(fresh);
    const inReach = distanceTo(fresh) <= (fresh.type === "node" ? REACH : MOUSE_REACH);
    ctx.strokeStyle = inReach ? "#ecc97f" : "rgba(236,201,127,.45)";
    ctx.setLineDash(inReach ? [] : [5, 4]);
    ctx.beginPath();
    for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) ctx.lineTo(...iso(px, py, 1));
    ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
  }

  // ---- Drawing the character --------------------------------------------------------------
  const baseRender = render;
  render = function () {
    baseRender();
    try {
      pen = ctx;
      ctx.save();
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      applyCamera(ctx);
      drawHover();
      const target = !open && nearest();
      if (target) {
        const [sx, sy] = iso(target.at[0] + 0.5, target.at[1] + 0.5, 34);
        ctx.fillStyle = "rgba(36,25,16,.85)";
        ctx.strokeStyle = "#c9a15a";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ecc97f";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("E", sx, sy + 0.5);
      }
      for (const [index, worker] of colony.workers.entries()) {
        const order = orders.get(worker.name);
        if (!order || colony.workerAway?.(worker)) continue;
        const [sx, sy] = iso(...drawnPosition(worker), 36);
        const art = ORDERS.find(entry => entry.id === order)?.icon;
        if (art && typeof drawItemIcon === "function") {
          ctx.fillStyle = "rgba(36,25,16,.8)";
          ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
          drawItemIcon(ctx, art, sx - 7, sy - 7, 14);
        }
        void index;
      }
      const action = player.gathering ? (WORKER_GATHER_ACTION[player.gathering.item] ?? "pick") : player.moving ? "walk" : "stand";
      const carried = Object.keys(player.bag)[0];
      const pose = { action, frame: player.gathering && typeof animFrame === "function" ? animFrame(`worker-${action}`, WORKER_ACTION_FPS[action] ?? 8, WORKER_FRAMES, 0) : 0,
        stride: player.moving ? Math.sin(performance.now() / 1000 * 18) * 0.08 : 0, cargo: player.moving && carried ? carried : null };
      drawWorker({ name: "You", color: "#ecc97f", x: player.x, y: player.y, tile: [Math.floor(player.x), Math.floor(player.y)], nextTile: null,
        facing: player.facing, cargo: {}, job: null }, true, pose);
      // A brass marker over your head so you can find yourself.
      const [hx, hy] = iso(player.x, player.y, 40);
      ctx.fillStyle = "#ecc97f";
      ctx.strokeStyle = "#241910";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(hx - 5, hy - 6); ctx.lineTo(hx + 5, hy - 6); ctx.lineTo(hx, hy + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (player.path.length) {
        const [ex, ey] = player.path.at(-1);
        const [mx, my] = iso(ex, ey);
        ctx.strokeStyle = "rgba(236,201,127,.8)";
        ctx.beginPath(); ctx.ellipse(mx, my, 10, 5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    } catch (error) {
      ctx.restore();
      console.warn("play-character draw", error);
    }
  };

  // ---- Taps on the map --------------------------------------------------------------------
  const baseBuildClick = typeof buildOnClick === "function" ? buildOnClick : null;
  buildOnClick = function (mapXY, event) {
    if (baseBuildClick?.(mapXY, event)) return true;
    const [x, y] = mapXY;
    const worker = workerAt(x, y, event?.pointerType === "touch" ? 26 : 17);
    if (worker !== null) { openWorker(worker); return true; }
    const [tx, ty] = unproject(x, y).map(Math.floor);
    const thing = thingAtTile(tx, ty);
    if (thing) {
      // Stations and stockpiles open from a distance; deposits need your hands on them.
      const reach = thing.type === "node" ? REACH : MOUSE_REACH;
      if (distanceTo(thing) <= reach) { openThing(thing); if (thing.type === "node") startGather(thing.node); }
      else { closePanel(); walkTo(thing.at[0], thing.at[1], thing); }
      return true;
    }
    closePanel();
    if (colony.walkable([tx, ty])) walkTo(tx, ty);
    return true;
  };

  // ---- UI -----------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
  .pc-dock{position:fixed;left:12px;bottom:calc(var(--bar-h,76px) + 34px);display:flex;gap:8px;z-index:40}
  .pc-dock button{display:flex;align-items:center;gap:6px;min-height:44px;padding:6px 12px;font-weight:600}
  .pc-dock button img{width:22px;height:22px}
  .pc-panel{position:fixed;left:50%;bottom:calc(var(--bar-h,76px) + 88px);transform:translateX(-50%);width:min(440px,calc(100vw - 20px));
    background:linear-gradient(180deg,#3a2a1e,#2e2117);border:1px solid #140d08;border-radius:10px;padding:12px 14px;z-index:41;color:var(--ink,#f3e7cc);
    box-shadow:inset 0 0 0 1px #7d5f2c,inset 0 0 0 3px #22170f,0 10px 26px rgba(0,0,0,.55)}
  .pc-panel[hidden]{display:none}
  .pc-panel h3{margin:0 0 8px;font-family:var(--serif,serif);font-size:17px;color:#ecc97f;display:flex;justify-content:space-between;align-items:center}
  .pc-panel h3 button{min-height:32px;padding:2px 10px}
  .pc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}
  .pc-slot{position:relative;width:52px;height:52px;display:grid;place-items:center;padding:0;background:#241910;border:1px solid #5a4530;border-radius:6px}
  .pc-slot img{width:32px;height:32px}
  .pc-slot b{position:absolute;right:3px;bottom:1px;font-size:12px;color:#f3e7cc;text-shadow:0 1px 0 #000}
  .pc-slot small{position:absolute;left:3px;top:1px;font-size:9px;color:#c4af8a;text-transform:uppercase;letter-spacing:.04em}
  .pc-slot.empty{opacity:.55}
  .pc-slot.wants{border-color:#ecc97f;box-shadow:0 0 0 1px #ecc97f inset}
  .pc-arrow{color:#c4af8a;font-size:18px}
  .pc-bar{height:8px;flex:1;min-width:80px;background:#241910;border:1px solid #5a4530;border-radius:4px;overflow:hidden}
  .pc-bar i{display:block;height:100%;background:linear-gradient(90deg,#f0a54a,#ecc97f)}
  .pc-sub{font-size:12px;color:#c4af8a;margin:8px 0 2px}
  .pc-orders button{min-height:44px;display:flex;gap:6px;align-items:center}
  .pc-orders button[aria-pressed=true]{border-color:#ecc97f;color:#ecc97f}
  .pc-orders img{width:20px;height:20px}
  .pc-flash{position:fixed;left:50%;top:40%;transform:translateX(-50%);background:#241910;border:1px solid #c9a15a;color:#ecc97f;padding:8px 14px;border-radius:8px;z-index:50;pointer-events:none;font-weight:600}
  .pc-flash[hidden]{display:none}
  .pc-badge{position:fixed;left:12px;bottom:calc(var(--bar-h,76px) + 84px);z-index:40;background:#c9a15a;color:#241910;font:600 10px var(--sans,sans-serif);padding:2px 8px;border-radius:4px;letter-spacing:.05em}
  .pc-help{position:fixed;right:12px;bottom:calc(var(--bar-h,76px) + 12px);z-index:40;font-size:12px;color:#c4af8a;background:rgba(36,25,16,.8);padding:6px 10px;border-radius:6px}
  @media (pointer:coarse){.pc-help{display:none}}
  .tour,#tour,#fuel-line,#alert-stack{display:none!important}
  `;
  document.head.append(style);

  const badge = Object.assign(document.createElement("div"), { className: "pc-badge", textContent: "PROTOTYPE · saving off" });
  const dock = Object.assign(document.createElement("div"), { className: "pc-dock" });
  dock.innerHTML = `<button type="button" data-act="bag" aria-label="Bag"></button><button type="button" data-act="use"></button><button type="button" data-act="hire"></button>`;
  const panel = Object.assign(document.createElement("section"), { className: "pc-panel", hidden: true });
  panel.setAttribute("aria-live", "polite");
  const flashEl = Object.assign(document.createElement("div"), { className: "pc-flash", hidden: true });
  const help = Object.assign(document.createElement("div"), { className: "pc-help", textContent: "WASD move · click a station to open it · click ground to walk · drag to look" });
  document.body.append(badge, dock, panel, flashEl, help);

  let flashTimer;
  function flash(text) {
    flashEl.textContent = text;
    flashEl.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flashEl.hidden = true; }, 1200);
  }

  let dockSignature = "";
  function refreshDock() {
    const near = nearest();
    const signature = `${bagCount()}|${near?.type}:${near?.id}|${hireCostShort()}`;
    if (signature === dockSignature) return;
    dockSignature = signature;
    const [bagButton, useButton, hireButton] = dock.children;
    bagButton.innerHTML = `${icon("Boards", 22)}<span>${bagCount()}/${BAG_CAP}</span>`;
    useButton.hidden = !near;
    if (near) useButton.innerHTML = `${near.type === "node" ? icon(near.name, 22) : ""}<span>${near.type === "node" ? "Gather" : "Open"}</span>`;
    hireButton.innerHTML = `<span>Hire</span>${icon("Wood", 18)}<span>6</span>`;
    hireButton.disabled = hireCostShort();
  }
  dock.addEventListener("click", event => {
    const act = event.target.closest("button")?.dataset.act;
    if (act === "bag") open?.type === "bag" ? closePanel() : openThing({ type: "bag", name: "Bag", at: [player.x - 0.5, player.y - 0.5] });
    if (act === "use") useNearest();
    if (act === "hire") hire();
  });

  let open = null;
  let lastPanelDraw = 0;
  function useNearest() {
    const thing = nearest();
    if (!thing) return;
    openThing(thing);
    if (thing.type === "node") startGather(thing.node);
  }
  function openThing(thing) { open = thing; panel.dataset.open = "1"; drawPanel(); }
  function openWorker(index) { open = { type: "worker", index }; panel.dataset.open = "1"; drawPanel(); }
  function closePanel() { open = null; player.gathering = null; delete panel.dataset.open; panel.hidden = true; }
  function startGather(node) {
    if (bagCount() >= BAG_CAP) { flash("Bag full"); return; }
    player.gathering = node;
    gatherAt = performance.now() + GATHER_SECONDS * 1000;
  }

  const slot = (item, count, tag, act, extra = "") =>
    `<button type="button" class="pc-slot ${count ? "" : "empty"} ${extra}" data-act="${act}" data-item="${item ?? ""}">${tag ? `<small>${tag}</small>` : ""}${item ? icon(item) : ""}<b>${count || ""}</b></button>`;
  function bagRow(wants = []) {
    const items = Object.entries(player.bag).filter(([, count]) => count > 0);
    return `<div class="pc-sub">Bag ${bagCount()}/${BAG_CAP}</div><div class="pc-row">${items.length
      ? items.map(([item, count]) => slot(item, count, "", "bag", wants.includes(item) ? "wants" : "")).join("") : '<span class="pc-sub">Empty</span>'}</div>`;
  }

  function drawPanel() {
    lastPanelDraw = performance.now();
    if (!open) { panel.hidden = true; return; }
    panel.hidden = false;
    let html = "";
    if (open.type === "machine") {
      const kind = open.id;
      const site = colony.industry[kind];
      const recipe = INDUSTRY[kind];
      const input = colony.industryInput(kind);
      const fuelItem = recipe.fuel ? industryFuelItem(kind) : null;
      const output = colony.industryOutput?.(kind) ?? recipe.output;
      const progress = machineProgress(kind);
      html = `<h3><span>${recipe.label}</span><button type="button" data-act="close" aria-label="Close">✕</button></h3>
        <div class="pc-row">${slot(input, site.input, "in", "take-input")}${fuelItem ? slot(fuelItem, site.fuel, "fuel", "take-fuel") : ""}
        <span class="pc-arrow">→</span><div class="pc-bar"><i style="width:${Math.round((progress?.share ?? 0) * 100)}%"></i></div>
        <span class="pc-arrow">→</span>${slot(output, site.output, "out", "take-output")}</div>
        <div class="pc-sub">${progress ? (progress.by ? `${progress.by} is working it` : "Cooking") : site.input >= colony.industryBatchNeed(kind) && site.fuel >= recipe.fuel ? "Ready" : "Idle"}</div>
        ${bagRow([input, fuelItem].filter(Boolean))}`;
    } else if (open.type === "pile") {
      const pile = colony.pile(open.id);
      const items = Object.entries(pile?.inventory ?? {}).filter(([, count]) => count > 0);
      html = `<h3><span>Stockpile ${countSlots(pile.inventory)}/${STOCKPILE_CAPACITY}</span><button type="button" data-act="close" aria-label="Close">✕</button></h3>
        <div class="pc-row">${items.length ? items.map(([item, count]) => slot(item, count, "", "take-pile")).join("") : '<span class="pc-sub">Empty</span>'}</div>
        ${bagRow(Object.keys(player.bag))}`;
    } else if (open.type === "node") {
      const node = open.node;
      html = `<h3><span>${node.item}</span><button type="button" data-act="close" aria-label="Close">✕</button></h3>
        <div class="pc-row">${slot(node.item, node.remaining, "left", "gather")}
        <button type="button" data-act="gather" style="min-height:44px">${player.gathering ? "Gathering…" : "Gather"}</button></div>
        ${bagRow()}`;
    } else if (open.type === "bag") {
      html = `<h3><span>Bag</span><button type="button" data-act="close" aria-label="Close">✕</button></h3>${bagRow()}`;
    } else if (open.type === "worker") {
      const worker = colony.workers[open.index];
      if (!worker) { closePanel(); return; }
      const order = orders.get(worker.name) ?? null;
      let doing = "";
      try { doing = worker.job ? frontierJobLabel(worker) : "Looking for work"; } catch { doing = ""; }
      html = `<h3><span style="color:${worker.color}">${worker.name}</span><button type="button" data-act="close" aria-label="Close">✕</button></h3>
        <div class="pc-sub">${doing}</div>
        <div class="pc-row pc-orders">${ORDERS.map(entry => `<button type="button" data-act="order" data-order="${entry.id ?? ""}" aria-pressed="${entry.id === order}">${entry.icon ? icon(entry.icon, 20) : ""}${entry.label}</button>`).join("")}</div>`;
    }
    panel.innerHTML = html;
  }

  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || !open) return;
    const act = button.dataset.act;
    const item = button.dataset.item;
    const room = BAG_CAP - bagCount();
    if (act === "close") { closePanel(); return; }
    if (open.type === "machine") {
      const kind = open.id;
      const site = colony.industry[kind];
      const recipe = INDUSTRY[kind];
      const input = colony.industryInput(kind);
      const fuelItem = recipe.fuel ? industryFuelItem(kind) : null;
      if (act === "take-input" && site.input > 0) { const n = Math.min(site.input, room); site.input -= n; bagAdd(input, n); }
      if (act === "take-fuel" && site.fuel > 0) { const n = Math.min(site.fuel, room); site.fuel -= n; bagAdd(fuelItem, n); }
      if (act === "take-output" && site.output > 0) { const n = Math.min(site.output, room); site.output -= n; bagAdd(recipe.output === input ? input : colony.industryOutput?.(kind) ?? recipe.output, n); }
      if (act === "bag" && item === input) {
        const n = Math.min(player.bag[item], Math.max(0, INDUSTRY_INPUT * 2 - site.input));
        if (!n) flash("Full"); else { site.input += n; bagAdd(item, -n); handRuns[kind] ??= { work: null }; }
      } else if (act === "bag" && item === fuelItem) {
        const n = Math.min(player.bag[item], Math.max(0, FURNACE_FUEL * 2 - site.fuel));
        if (!n) flash("Full"); else { site.fuel += n; bagAdd(item, -n); handRuns[kind] ??= { work: null }; }
      } else if (act === "bag") flash(`Takes ${input}${fuelItem ? ` and ${fuelItem}` : ""}`);
    } else if (open.type === "pile") {
      const pile = colony.pile(open.id);
      if (act === "take-pile") {
        const free = colony.freeStock(item, pile.id);
        const n = Math.min(pile.inventory[item], room, 10);
        if (free <= 0 && n) flash("Crew has claimed it, taking anyway");
        if (n) { pile.inventory[item] -= n; bagAdd(item, n); } else flash("Bag full");
      }
      if (act === "bag") {
        const n = Math.min(player.bag[item], STOCKPILE_CAPACITY - countSlots(pile.inventory));
        if (!n) flash("Stockpile full"); else { pile.inventory[item] += n; bagAdd(item, -n); }
      }
    } else if (open.type === "node") {
      if (act === "gather") player.gathering ? (player.gathering = null) : startGather(open.node);
    } else if (open.type === "worker") {
      if (act === "order") {
        const worker = colony.workers[open.index];
        const order = button.dataset.order || null;
        if (order) orders.set(worker.name, order); else orders.delete(worker.name);
        // Drop a job that has not started yet, so the order takes hold now.
        if (order && worker.job && !worker.job.started && !["deliver", "build"].includes(worker.job.stage) && !worker.cargo[worker.job.item]) {
          try { colony.releaseJob ? colony.releaseJob(worker) : (worker.job = null); } catch { worker.job = null; }
        }
      }
    }
    drawPanel();
  });

  // Stop the crew bar's own click from stealing focus the player wants for the map.
  canvas.focus?.();
  refresh();
  render();
  requestAnimationFrame(update);
  globalThis.aftervoltPlay = { player, orders, handRuns, things, hire };
})();
