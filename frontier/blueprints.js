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
//
// P1 ticket 4 `blueprint-queue` adds the cabin and carpentry shop (upgrades in place: the order picks the
// shelter or the bench for you) and the M5.6 stations (kiln, glassworks, salvage bench, joinery, loom, lamp
// press), which the crew's industry loop takes through `takeStationOrder`. The Build pane, cancel with refund
// and the crew's own proposals are in frontier/blueprint-queue.js.
const STATION_KINDS = Object.freeze(["kiln", "glassworks", "salvage", "joinery", "loom", "press"]);
const UPGRADE_KINDS = Object.freeze(["cabin", "carpentry-shop"]);
const BLUEPRINT_COST = Object.freeze({ stockpile: EXTRA_COST, field: FIELD_COST, shelter: SHELTER_COST, cabin: CABIN_COST, bunkhouse: BUNKHOUSE_COST,
  ...Object.fromEntries(STATION_KINDS.map(kind => [kind, INDUSTRY[kind].cost])), "carpentry-shop": SHOP_COST });
const BLUEPRINT_LABEL = Object.freeze({ stockpile: "Stockpile", field: "Field", shelter: "Shelter", cabin: "Cabin", bunkhouse: "Bunkhouse",
  ...Object.fromEntries(STATION_KINDS.map(kind => [kind, INDUSTRY[kind].label])), "carpentry-shop": "Carpentry shop" });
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

  // The tiles a blueprint covers: 2 x 2 for a building, the bench's own row for the carpentry shop.
  blueprintFootprint(entry) {
    return entry.kind === "carpentry-shop" ? frontierFootprint(entry.tile, BENCH_WIDTH, 1, entry.orientation)
      : frontierFootprint(entry.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, entry.orientation);
  }

  // Tiles under every blueprint's footprint (as frontierKey strings), except one.
  blueprintTiles(exceptId = null) {
    const keys = new Set();
    for (const entry of this.blueprints) {
      if (entry.id === exceptId) continue;
      for (const point of this.blueprintFootprint(entry)) keys.add(frontierKey(point));
    }
    return keys;
  }

  // The bill: a cabin's depends on glass being on.
  blueprintCost(kind) {
    return kind === "cabin" ? this.cabinCost() : BLUEPRINT_COST[kind];
  }

  // Is this kind part of the run? The M5.6 buildings only show up when their flag is on.
  blueprintOn(kind) {
    return kind === "kiln" || kind === "cabin" ? this.brickOn() : kind === "glassworks" ? this.glassOn() : kind === "salvage" ? this.salvageOn()
      : COMFORT_KINDS.includes(kind) ? this.comfortsOn() : kind === "carpentry-shop" ? this.upkeepOn() : kind === "bunkhouse" ? this.bunkhouseOn() : true;
  }

  // For an upgrade in place: the shelter or the bench it will be, or null (with a reason) when there is none yet.
  blueprintTarget(kind, exceptId = null) {
    if (kind === "carpentry-shop") {
      return this.bench?.status === "commissioned" ? { tile: [...this.bench.tile], orientation: this.bench.orientation } : null;
    }
    const waiting = this.blueprints.filter(entry => entry.kind === "cabin" && entry.id !== exceptId).length;
    const shelter = this.shelters[this.cabins.length + waiting];
    return shelter?.status === "commissioned" ? { tile: [...shelter.tile], orientation: shelter.orientation } : null;
  }

  // Why this kind cannot be ordered right now, or null when it can. The Build menu reads this.
  blueprintGate(kind) {
    const locked = this.researchNeed(kind);
    if (locked) return locked;
    if (kind === "stockpile" && this.project?.status !== "commissioned") return "Needs the first stockpile.";
    if (["field", "shelter"].includes(kind) && this.farm?.status !== "commissioned") return "Needs the farm.";
    if (STATION_KINDS.includes(kind) && this.industry.furnace?.status !== "commissioned") return "Needs the stone furnace.";
    if (kind === "bunkhouse" && (this.shelters.length < SHELTER_CAP || this.shelters.some(site => site.status !== "commissioned"))) return `Needs all ${SHELTER_CAP} shelters built.`;
    if (kind === "loom" && !this.nodes.some(node => node.item === "Reeds" && this.route(this.map.camp, node.tile) !== null)) return "Needs a reed bed in reach.";
    if (this.blueprintRoom(kind) <= 0) {
      return STATION_KINDS.includes(kind) ? (this.industry[kind] ? "Already built or under way." : "Already ordered.")
        : kind === "cabin" ? (this.cabins.length >= this.shelters.length ? "Every shelter is a cabin." : "Already ordered.")
        : kind === "carpentry-shop" ? (this.upkeep?.shop ? "Already built." : "Already ordered.") : "At its cap.";
    }
    if (UPGRADE_KINDS.includes(kind) && !this.blueprintTarget(kind)) return kind === "cabin" ? "Needs a finished shelter." : "Needs the workbench.";
    return null;
  }

  // How many more of a kind the caps allow, counting waiting blueprints.
  blueprintRoom(kind, exceptId = null) {
    const waiting = this.blueprints.filter(entry => entry.kind === kind && entry.id !== exceptId).length;
    const cap = kind === "stockpile" ? (this.map.sites.expansion?.length ?? 0) - this.extraPiles.length
      : kind === "field" ? FIELD_CAP - this.fields.length : kind === "shelter" ? SHELTER_CAP - this.shelters.length
      : kind === "bunkhouse" ? BUNKHOUSE_CAP - this.bunkhouses.length
      : kind === "cabin" ? this.shelters.length - this.cabins.length : kind === "carpentry-shop" ? Number(!this.upkeep?.shop)
      : Number(!this.industry[kind]);
    return cap - waiting;
  }

  // Can this blueprint stand here? `{ ok, reason, site }`: the reason in plain words when not, the
  // site (tile, entrance, orientation) when it can. Read-only; `id` leaves that blueprint's own tiles out.
  blueprintFit(kind, tile, orientation = 0, id = null) {
    const no = reason => ({ ok: false, reason });
    if (!Object.hasOwn(BLUEPRINT_COST, kind)) return no("The crew does not know that building.");
    if (!this.blueprintOn(kind)) return no("That building is not part of this run.");
    const locked = this.researchNeed(kind);
    if (locked) return no(locked);
    if (!Array.isArray(tile) || tile.length !== 2 || !tile.every(Number.isInteger) || ![0, 1, 2, 3].includes(orientation)) return no("That is not a place on the map.");
    // An upgrade stands where its shelter or bench already is, so only the thing it upgrades has to be there.
    if (kind === "cabin") return this.cabins.length < this.shelters.length ? { ok: true, site: { tile: [...tile], orientation } } : no("Every shelter is a cabin already.");
    if (kind === "carpentry-shop") return this.upkeep?.shop ? no("The workbench is a carpentry shop already.") : { ok: true, site: { tile: [...tile], orientation } };
    const footprint = frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, orientation);
    const entrance = frontierEntrance(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, orientation);
    for (const [x, y] of footprint) {
      if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return no("That is off the map.");
      if (!this.tileKnown([x, y])) return no("The crew has not scouted that ground yet.");
      const surface = this.surface(x, y);
      if (surface !== "land") return no(surface === "water" ? "Water is in the way." : "A cliff is in the way.");
    }
    const blocked = this.blockedTiles();
    const reserved = this.blueprintTiles(id);
    const sites = [this.project, this.bench, this.farm, this.workshop, this.power?.generator, ...(this.power?.poles ?? []),
      ...this.extraPiles, ...Object.values(this.industry), this.district?.site, this.market.post, ...this.fields, ...this.homeSites()].filter(Boolean);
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
        : STATION_KINDS.includes(kind) ? "There is one already, built or ordered."
        : `The cap is reached: ${kind === "field" ? `${FIELD_CAP} fields` : kind === "bunkhouse" ? `${BUNKHOUSE_CAP} bunkhouses` : `${SHELTER_CAP} shelters`}.`);
    }
    if (kind === "stockpile" && this.project?.status !== "commissioned") return no("Build the first stockpile before another.");
    if (["field", "shelter"].includes(kind) && this.farm?.status !== "commissioned") return no("Build the farm first.");
    if (STATION_KINDS.includes(kind) && this.industry.furnace?.status !== "commissioned") return no("Build the stone furnace first.");
    if (kind === "loom" && this.blueprintGate("loom") === "Needs a reed bed in reach.") return no("The loom needs a reed bed in reach.");
    const reach = (from, radius) => Math.max(Math.abs(tile[0] - from[0]), Math.abs(tile[1] - from[1])) <= radius;
    // Camp reach grows with the camp: near the campfire or near anything the crew has finished.
    if (kind === "stockpile" && !this.nearCamp(tile, BLUEPRINT_PILE_RADIUS)) return no("It is too far from camp.");
    if ((kind === "shelter" || kind === "bunkhouse") && !this.nearCamp(tile, SHELTER_RADIUS)) return no("It is too far from camp.");
    if (STATION_KINDS.includes(kind) && !this.nearCamp(tile, KILN_RADIUS)) return no("It is too far from camp.");
    if (kind === "field") {
      if (!reach(this.farm.tile, FIELD_RADIUS)) return no("It is too far from the farm.");
      if (!this.fieldWaterAccess(entrance)) return no(this.drainOn() ? `A field needs water within ${DRAIN_REACH} tiles of its doorway.` : "A field needs a doorway beside water.");
    }
    const cacheKey = `${id ?? "?"}|${kind}|${tile}|${orientation}|${this.navigationRevision}|${this.closedTiles.size}|${this.nodes.length}|${this.workers.length}|${reserved.size}`;
    this.blueprintFits ??= new Map();
    if (!this.blueprintFits.has(cacheKey)) {
      if (this.blueprintFits.size > 64) this.blueprintFits.clear();
      const found = this.chooseFootprint(kind === "field" ? "farm" : "expansion", [], [tile], { orientations: [orientation], except: id, drained: kind === "field" });
      this.blueprintFits.set(cacheKey, found ? { ok: true, site: { tile: [...found.tile], entrance: [...found.entrance], orientation: found.orientation } }
        : no("It would cut off a route the crew uses."));
    }
    return this.blueprintFits.get(cacheKey);
  }

  // Operator command: place a blueprint. `{ ok, id }`, or `{ ok: false, reason }`.
  placeBlueprint(kind, tile, orientation = 0) {
    if (this.blueprints.length >= BLUEPRINT_LIMIT) return { ok: false, reason: `${BLUEPRINT_LIMIT} blueprints are waiting. Cancel one first.` };
    if (UPGRADE_KINDS.includes(kind)) {
      // The order picks the shelter or the bench for you.
      const gate = Object.hasOwn(BLUEPRINT_COST, kind) && this.blueprintOn(kind) ? this.blueprintGate(kind) : "That building is not part of this run.";
      if (gate) return { ok: false, reason: gate };
      ({ tile, orientation } = this.blueprintTarget(kind));
    }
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
    const cost = this.blueprintCost(entry.kind);
    const short = Object.entries(cost).map(([item, count]) => [item, count - this.campStock(item)]).filter(([, lack]) => lack > 0);
    if (!this.blueprintOn(entry.kind)) return "Skipped: that building is not part of this run.";
    const locked = this.researchNeed(entry.kind);
    if (locked) return `Waiting for research: ${locked}`;
    if (short.length) return `Waiting for ${short.map(([item, lack]) => `${lack} ${item.toLowerCase()}`).join(" and ")}.`;
    if (STATION_KINDS.includes(entry.kind)) {
      if (this.industry[entry.kind]) return "Skipped: there is one already, built or under way.";
      if (this.industry.furnace?.status !== "commissioned") return "Waiting for the stone furnace.";
    }
    if (entry.kind === "cabin") {
      if (this.cabins.length >= this.shelters.length) return "Skipped: every shelter is a cabin already.";
      if (this.shelters[this.cabins.length].status !== "commissioned") return `Waiting for shelter ${this.cabins.length + 1} to be built.`;
    }
    if (entry.kind === "carpentry-shop") {
      if (this.upkeep.shop) return "Skipped: the workbench is a carpentry shop already.";
      return this.bench?.status === "commissioned" ? null : "Waiting for the workbench.";
    }
    if (entry.kind === "bunkhouse") {
      if (this.shelters.length < SHELTER_CAP || this.shelters.some(site => site.status !== "commissioned")) return `Waiting for all ${SHELTER_CAP} shelters to be built.`;
      if (this.freeBed() >= 0) return "Waiting: a free bed is filled first.";
    }
    if (entry.kind === "shelter") {
      const crops = food.stock + food.farmFood;
      const plenty = this.workers.length * SHELTER_CROPS_PER_WORKER;
      if (this.householdsOn()) {
        const wait = this.householdShelterWait();
        if (wait) return wait;
        if (!food.ready) return "Waiting for food: the crew is hungry right now.";
      } else if (!food.ready || crops < plenty) return `Waiting for food: ${crops} of the ${plenty} crops a new settler needs are stored.`;
      if (this.householdsOn() ? this.freeBed() >= 0 : this.vacantShelter()) return "Waiting: an empty shelter is filled first.";
      if (this.growthKitWait()) return "Waiting for tool kits to be made.";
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
      // Stations go through the industry loop (takeStationOrder) and the carpentry shop through upkeep.
      if (STATION_KINDS.includes(entry.kind) || entry.kind === "carpentry-shop" || this.blueprintWhy(entry, food) !== null) continue;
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

  // The industry loop's turn: the first station order the crew can start becomes the usual marked site.
  takeStationOrder(worker) {
    for (const entry of this.blueprintList()) {
      if (!STATION_KINDS.includes(entry.kind) || this.blueprintWhy(entry) !== null) continue;
      const fit = this.blueprintFit(entry.kind, entry.tile, entry.orientation, entry.id);
      if (!fit.ok) continue;
      this.takeBlueprint(entry);
      this.proposeIndustry(worker, entry.kind, { site: fit.site,
        reason: `You ordered a ${BLUEPRINT_LABEL[entry.kind].toLowerCase()} at ${entry.tile.join(",")}, so the crew builds it now.` });
      this.say(worker.name, `On it. The ${BLUEPRINT_LABEL[entry.kind].toLowerCase()} you ordered goes up at ${entry.tile.join(",")}.`);
      return true;
    }
    return false;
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
      for (const [x, y] of this.blueprintFootprint(entry)) {
        if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height || this.surface(x, y) !== "land" || reserved.has(frontierKey([x, y]))) return false;
        reserved.add(frontierKey([x, y]));
      }
    }
    // Caps are not checked here: the crew's own growth may fill a cap after the order, and the blueprint then waits, skipped with that reason.
    return true;
  }

  // The build menu: what the operator can place, with each cost and whether stock covers it. The M5.6
  // buildings only appear when their flag is on; an upgrade (cabin, carpentry shop) is placed with one click.
  blueprintMenu() {
    return Object.keys(BLUEPRINT_COST).filter(kind => this.blueprintOn(kind)).map(kind => {
      const cost = this.blueprintCost(kind);
      const why = this.blueprintGate(kind);
      return { kind, label: BLUEPRINT_LABEL[kind], cost: { ...cost }, affordable: Object.entries(cost).every(([item, count]) => this.campStock(item) >= count),
        available: why === null, why, upgrade: UPGRADE_KINDS.includes(kind) };
    });
  }
});
