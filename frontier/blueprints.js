"use strict";

// P1 ticket 3 `blueprint-orders`: the operator places a blueprint (a stockpile, a field or a shelter) and
// the crew builds it when it can. A blueprint is `{ id, kind, tile, orientation, order, placedTick, by }`
// in `colony.blueprints`, saved as the optional `save.blueprints` `{ next, list }` (a run that never
// placed one saves exactly as before).
//
// An order picks what and where, not whether it is safe: caps stay (a stockpile only where the map has an
// expansion slot left, FIELD_CAP fields, SHELTER_CAP shelters), a shelter waits until food is plentiful
// and no tool kit is owed, and a blueprint whose ground became blocked is skipped with a reason. The
// crew's camp goal takes the first blueprint it can supply (`blueprintPlan`, called from `campPlan`),
// turns it into the same marked site its own proposals use (`proposeCamp`) and stages and builds it with
// the existing supply, haul and build jobs, so nothing new walks or carries. Plan: docs/context/player-tools.md.
const BLUEPRINT_COST = Object.freeze({ stockpile: EXTRA_COST, field: FIELD_COST, shelter: SHELTER_COST });
const BLUEPRINT_LABEL = Object.freeze({ stockpile: "Stockpile", field: "Field", shelter: "Shelter" });
const BLUEPRINT_LIMIT = 8;
const BLUEPRINT_PILE_RADIUS = 14;

frontierMixin(FrontierColony, class {
  // Waiting blueprints, first in line first.
  blueprintList() {
    return [...this.blueprints].sort((a, b) => a.order - b.order);
  }

  blueprintById(id) {
    return this.blueprints.find(entry => entry.id === id) ?? null;
  }

  // Tiles under every blueprint's footprint (as frontierKey strings), except one.
  blueprintTiles(exceptId = null) {
    const keys = new Set();
    for (const entry of this.blueprints) {
      if (entry.id === exceptId) continue;
      for (const point of frontierFootprint(entry.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, entry.orientation)) keys.add(frontierKey(point));
    }
    return keys;
  }

  // How many more of a kind the caps allow, counting waiting blueprints.
  blueprintRoom(kind, exceptId = null) {
    const waiting = this.blueprints.filter(entry => entry.kind === kind && entry.id !== exceptId).length;
    const cap = kind === "stockpile" ? (this.map.sites.expansion?.length ?? 0) - this.extraPiles.length
      : kind === "field" ? FIELD_CAP - this.fields.length : SHELTER_CAP - this.shelters.length;
    return cap - waiting;
  }

  // Can this blueprint stand here? `{ ok, reason, site }`: the reason in plain words when not, the
  // site (tile, entrance, orientation) when it can. Read-only; `id` leaves that blueprint's own tiles out.
  blueprintFit(kind, tile, orientation = 0, id = null) {
    const no = reason => ({ ok: false, reason });
    if (!Object.hasOwn(BLUEPRINT_COST, kind)) return no("The crew does not know that building.");
    if (!Array.isArray(tile) || tile.length !== 2 || !tile.every(Number.isInteger) || ![0, 1, 2, 3].includes(orientation)) return no("That is not a place on the map.");
    const footprint = frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, orientation);
    const entrance = frontierEntrance(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, orientation);
    for (const [x, y] of footprint) {
      if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return no("That is off the map.");
      const surface = this.surface(x, y);
      if (surface !== "land") return no(surface === "water" ? "Water is in the way." : "A cliff is in the way.");
    }
    const blocked = this.blockedTiles();
    const reserved = this.blueprintTiles(id);
    const sites = [this.project, this.bench, this.farm, this.workshop, this.power?.generator, ...(this.power?.poles ?? []),
      ...this.extraPiles, ...Object.values(this.industry), this.district?.site, this.market.post, ...this.fields, ...this.shelters].filter(Boolean);
    for (const point of footprint) {
      if (this.closedTiles.has(frontierKey(point))) return no("The crew cannot walk there; the tile is closed.");
      if (blocked.has(frontierKey(point))) return no("Something is already built there.");
      if (frontierSameTile(point, this.map.camp)) return no("That is the campfire.");
      if (this.nodes.some(node => frontierSameTile(node.tile, point))) return no("A resource deposit is there.");
      if (sites.some(site => frontierSameTile(site.entrance, point))) return no("It would block a doorway.");
      if (reserved.has(frontierKey(point))) return no("Another blueprint is there.");
    }
    if (this.blueprintRoom(kind, id) <= 0) {
      return no(kind === "stockpile" ? "The camp has no more room for stockpiles."
        : `The cap is reached: ${kind === "field" ? `${FIELD_CAP} fields` : `${SHELTER_CAP} shelters`}.`);
    }
    if (kind === "stockpile" ? this.project?.status !== "commissioned" : this.farm?.status !== "commissioned") {
      return no(kind === "stockpile" ? "Build the first stockpile before another." : "Build the farm first.");
    }
    const reach = (from, radius) => Math.max(Math.abs(tile[0] - from[0]), Math.abs(tile[1] - from[1])) <= radius;
    if (kind === "stockpile" && !reach(this.map.camp, BLUEPRINT_PILE_RADIUS)) return no("It is too far from camp.");
    if (kind === "shelter" && !reach(this.map.camp, SHELTER_RADIUS)) return no("It is too far from camp.");
    if (kind === "field") {
      if (!reach(this.farm.tile, FIELD_RADIUS)) return no("It is too far from the farm.");
      if (!this.farmWaterAccess(entrance)) return no("A field needs a doorway beside water.");
    }
    const cacheKey = `${id ?? "?"}|${kind}|${tile}|${orientation}|${this.navigationRevision}|${this.closedTiles.size}|${this.nodes.length}|${this.workers.length}|${reserved.size}`;
    this.blueprintFits ??= new Map();
    if (!this.blueprintFits.has(cacheKey)) {
      if (this.blueprintFits.size > 64) this.blueprintFits.clear();
      const found = this.chooseFootprint(kind === "field" ? "farm" : "expansion", [], [tile], { orientations: [orientation], except: id });
      this.blueprintFits.set(cacheKey, found ? { ok: true, site: { tile: [...found.tile], entrance: [...found.entrance], orientation: found.orientation } }
        : no("It would cut off a route the crew uses."));
    }
    return this.blueprintFits.get(cacheKey);
  }

  // Operator command: place a blueprint. `{ ok, id }`, or `{ ok: false, reason }`.
  placeBlueprint(kind, tile, orientation = 0) {
    if (this.blueprints.length >= BLUEPRINT_LIMIT) return { ok: false, reason: `${BLUEPRINT_LIMIT} blueprints are waiting. Cancel one first.` };
    const fit = this.blueprintFit(kind, tile, orientation);
    if (!fit.ok) return fit;
    const id = `bp-${this.blueprintNext++}`;
    const order = this.blueprints.reduce((top, entry) => Math.max(top, entry.order), 0) + 1;
    this.blueprints.push({ id, kind, tile: [...tile], orientation, order, placedTick: this.tick, by: "operator" });
    this.say("Operator", `Blueprint: ${BLUEPRINT_LABEL[kind].toLowerCase()} at ${tile.join(",")}.`);
    this.say(this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name,
      `A ${BLUEPRINT_LABEL[kind].toLowerCase()} at ${tile.join(",")}, understood. We start on it when the shortages are covered and there is stock for it.`);
    this.continuity.dirty = "operator placed a blueprint";
    return { ok: true, id };
  }

  // Operator command: drop a waiting blueprint. Nothing is staged for it yet, so nothing needs refunding.
  cancelBlueprint(id) {
    const index = this.blueprints.findIndex(entry => entry.id === id);
    if (index < 0) return false;
    const [entry] = this.blueprints.splice(index, 1);
    this.say("Operator", `Blueprint cancelled: ${BLUEPRINT_LABEL[entry.kind].toLowerCase()} at ${entry.tile.join(",")}.`);
    this.continuity.dirty = "operator cancelled a blueprint";
    return true;
  }

  // Operator command: move a blueprint one place earlier (-1) or later (+1) in line.
  moveBlueprint(id, step) {
    const list = this.blueprintList();
    const index = list.findIndex(entry => entry.id === id);
    const other = list[index + Math.sign(step)];
    if (index < 0 || !other) return false;
    [list[index].order, other.order] = [other.order, list[index].order];
    this.continuity.dirty = "operator moved a blueprint";
    return true;
  }

  // What stops this blueprint now, in plain words, or null when the crew can start it. `fit` is
  // checked last, since it walks routes.
  blueprintWhy(entry, food) {
    const cost = BLUEPRINT_COST[entry.kind];
    const short = Object.entries(cost).map(([item, count]) => [item, count - this.campStock(item)]).filter(([, lack]) => lack > 0);
    if (short.length) return `Waiting for ${short.map(([item, lack]) => `${lack} ${item.toLowerCase()}`).join(" and ")}.`;
    if (entry.kind === "shelter") {
      const crops = food.stock + food.farmFood;
      const plenty = this.workers.length * SHELTER_CROPS_PER_WORKER;
      if (!food.ready || crops < plenty) return `Waiting for food: ${crops} of the ${plenty} crops a new settler needs are stored.`;
      if (this.vacantShelter()) return "Waiting: an empty shelter is filled first.";
      if (this.kitDemand()) return "Waiting for tool kits to be made.";
    }
    const fit = this.blueprintFit(entry.kind, entry.tile, entry.orientation, entry.id);
    return fit.ok ? null : `Skipped: ${fit.reason}`;
  }

  // Reachable stock of an item: free stock in storage plus what the deposits still hold (as campAffordable counts it).
  campStock(item) {
    return this.piles().reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0)
      + this.nodes.reduce((sum, node) => sum + (node.item === item ? Math.max(0, node.remaining - this.nodeClaims(node)) : 0), 0);
  }

  // The camp goal's plan from the operator's line of blueprints: the first the crew can start, or null.
  blueprintPlan(food) {
    for (const entry of this.blueprintList()) {
      if (this.blueprintWhy(entry, food) !== null) continue;
      const fit = this.blueprintFit(entry.kind, entry.tile, entry.orientation, entry.id);
      return { kind: entry.kind, blueprint: entry, site: fit.site,
        why: `You ordered a ${BLUEPRINT_LABEL[entry.kind].toLowerCase()} at ${entry.tile.join(",")}, so the crew builds it now.` };
    }
    return null;
  }

  // The camp goal took this blueprint: it is a marked site now.
  takeBlueprint(entry) {
    this.blueprints = this.blueprints.filter(other => other.id !== entry.id);
  }

  // Save check for `save.blueprints`: shape, caps, unique ids and order. A blueprint whose ground has
  // since been built over is kept; the crew skips it with a reason.
  validBlueprints(block, tick) {
    const whole = value => Number.isSafeInteger(value) && value >= 0;
    if (!block || typeof block !== "object" || Array.isArray(block) || Object.keys(block).length !== 2) return false;
    const { next, list } = block;
    if (!whole(next) || next < 1 || !Array.isArray(list) || list.length > BLUEPRINT_LIMIT) return false;
    const ids = new Set();
    const orders = new Set();
    const reserved = new Set();
    for (const entry of list) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || Object.keys(entry).length !== 7) return false;
      const match = /^bp-(\d+)$/.exec(entry.id);
      if (!match || Number(match[1]) >= next || ids.has(entry.id) || !Object.hasOwn(BLUEPRINT_COST, entry.kind)
        || !Array.isArray(entry.tile) || entry.tile.length !== 2 || !entry.tile.every(Number.isInteger)
        || ![0, 1, 2, 3].includes(entry.orientation) || !whole(entry.order) || entry.order < 1 || orders.has(entry.order)
        || !whole(entry.placedTick) || entry.placedTick > tick || entry.by !== "operator") return false;
      ids.add(entry.id);
      orders.add(entry.order);
      for (const [x, y] of frontierFootprint(entry.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, entry.orientation)) {
        if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height || this.surface(x, y) !== "land" || reserved.has(frontierKey([x, y]))) return false;
        reserved.add(frontierKey([x, y]));
      }
    }
    // Caps are not checked here: the crew's own growth may fill a cap after the order, and the blueprint then waits, skipped with that reason.
    return true;
  }

  // The build menu: what the operator can place, with each cost and whether stock covers it.
  blueprintMenu() {
    return Object.keys(BLUEPRINT_COST).map(kind => {
      const room = this.blueprintRoom(kind);
      const ready = kind === "stockpile" ? this.project?.status === "commissioned" : this.farm?.status === "commissioned";
      const cost = BLUEPRINT_COST[kind];
      return { kind, label: BLUEPRINT_LABEL[kind], cost: { ...cost }, affordable: Object.entries(cost).every(([item, count]) => this.campStock(item) >= count),
        available: ready && room > 0, why: !ready ? (kind === "stockpile" ? "Needs the first stockpile." : "Needs the farm.")
          : room <= 0 ? "At its cap." : null };
    });
  }
});
