"use strict";

// Goals: colony reassessment, goal completion, workshop surveys and wait status.
frontierMixin(FrontierColony, class {
  reassessColony() {
    const state = this.continuity;
    if (state.startedTick === null && !this.stored("Drive assemblies")) return;
    if (state.startedTick === null) {
      state.startedTick = this.tick;
      const delivery = this.events.findLast(event => event.type === "fabrication-delivered" && event.item === "Drive assemblies");
      state.history.push({ id: state.nextId++, kind: "workshop", startedTick: this.workshop.proposedTick,
        finishedTick: delivery?.tick ?? this.tick, targetPile: null,
        outcome: delivery ? "Built the first workshop and stored its drive assembly."
          : "The first workshop and drive assembly were already complete when planning began." });
      state.dirty = "workshop project completed";
    }
    const outputs = this.followOnOutputs();
    const piles = this.piles().filter(pile => pile.inventory);
    const slots = piles.reduce((sum, pile) => sum + this.stockpileFree(pile.id), 0);
    const carried = this.workers.reduce((sum, worker) => {
      const delivery = worker.job?.stage === "deliver" && FOOD_ITEMS.includes(worker.job.item) ? worker.job.count : 0;
      return sum + frontierFood(worker) - delivery;
    }, 0);
    const hungry = this.workers.some(worker => worker.energy < 48 && !frontierFood(worker));
    const threshold = [carried < 4, hungry, slots === 0, this.stored("Crops") > 0,
      this.farm?.crop ?? "", outputs.map(({ item, waiting }) => item + waiting).join(",")].join("|");
    const trigger = state.dirty ?? (threshold !== state.threshold ? "stock or harvest threshold changed" : "periodic check");
    if (trigger === "periodic check" && state.lastCheck !== null && this.tick - state.lastCheck < this.urgencyTicks(CONTINUITY_RECHECK)
      && (state.blockedSince === null || this.tick !== state.blockedSince + this.urgencyTicks(EXPANSION_WAIT))) return;
    state.dirty = null;
    state.threshold = threshold;
    state.lastCheck = this.tick;

    const food = this.foodReserve();
    const urgent = hungry || carried < 4 && food.margin < 5 * this.pace.urgency;
    const reach = port => this.workers.some(worker => this.route(worker.nextTile || worker.tile, port));
    const pending = outputs.reduce((sum, entry) => sum + entry.waiting, 0);
    const inFlight = this.workers.filter(worker => INTO_PILE.includes(worker.job?.purpose) && worker.job.purpose !== "storage");
    const stranded = inFlight.filter(worker => worker.job.stage === "deliver"
      && !this.route(worker.nextTile || worker.tile, this.jobTile(worker)));
    const waitingCarrier = stranded.length > 0;
    const alternate = stranded.some(worker => piles.some(pile => pile.id !== this.pile(worker.job.pileId).id
      && this.stockpileFree(pile.id) >= worker.job.count && this.route(worker.nextTile || worker.tile, pile.entrance)));
    const reachableOutputs = outputs.filter(output => reach(output.entrance));
    const reachablePiles = piles.filter(pile => reach(pile.entrance));
    const pairedPiles = reachablePiles.filter(pile => !pending
      || reachableOutputs.some(output => this.route(output.entrance, pile.entrance)));
    const free = pairedPiles.reduce((sum, pile) => sum + this.stockpileFree(pile.id), 0);
    const jam = Boolean(reachableOutputs.length && free === 0 && pairedPiles.length);
    const blocked = jam || waitingCarrier || pending > 0 && (reachableOutputs.length < outputs.length || !pairedPiles.length);
    state.blockedSince = jam ? state.blockedSince ?? this.tick : null;
    const sustained = state.blockedSince !== null && this.tick - state.blockedSince >= this.urgencyTicks(EXPANSION_WAIT);
    const plannedWithdrawal = this.workers.some(({ job }) => job?.stage === "pickup" && OUT_OF_PILE.includes(job.purpose));
    const budget = Object.entries(EXTRA_COST).every(([item, count]) =>
      reachablePiles.reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0) >= count);
    const buildAllowed = sustained && !plannedWithdrawal && budget && !this.extraPiles.some(pile => !pile.inventory)
      && this.tick >= state.storageCooldown;
    const camp = FRONTIER_CAMP;
    const manhattan = tile => Math.abs(tile[0] - camp[0]) + Math.abs(tile[1] - camp[1]);
    // Wood yield: a worker cutting a stand with fewer than 3 left triggers a move to the next stand.
    const cuttingWood = this.workers.find(worker => worker.job?.stage === "gather"
      && worker.job.item === "Wood" && worker.job.node);
    let shortWood = null;
    if (cuttingWood) {
      const node = this.nodes.find(n => n.id === cuttingWood.job.node);
      if (node && node.remaining < 3) shortWood = node;
    }
    let yieldTarget = null;
    let yieldWait = false;
    if (shortWood) {
      // Count only stock nobody has claimed: another gatherer (a pit's wood run, say) may already be
      // cutting this stand, and claiming past what is left made the save invalid (v6 seed 42).
      const nextWood = this.nodes.filter(n => n.item === "Wood" && n.remaining - this.nodeClaims(n) >= 3
        && n.id !== shortWood.id)
        .sort((a, b) => manhattan(a.tile) - manhattan(b.tile)
          || this.kingDistance(a.tile, shortWood.tile) - this.kingDistance(b.tile, shortWood.tile))[0];
      if (nextWood && manhattan(nextWood.tile) <= 18) yieldTarget = nextWood;
      else if (this.nodes.some(n => n.item === "Wood" && n.remaining - this.nodeClaims(n) >= 3 && n.id !== shortWood.id
        && manhattan(n.tile) > 18)) yieldWait = true;
    }
    // Pressure: kits owed for worn tools or under the growth floor, and whether the wood and ore
    // in reach can make them.
    const owedKits = this.kitDemand();
    const kitsPossible = owedKits > 0 && this.kitsMakeable(owedKits);
    const wantedKits = kitsPossible ? owedKits : this.kitDemand(true);
    const dry = !kitsPossible && wantedKits > 0;
    const pressureWhy = owedKits > 0 ? this.pressureWhy(owedKits) : "";
    // Space (space ticket 2): with nothing in reach for the kits, clear land near camp when the
    // space survey says the cleared ground covers the shortfall.
    const space = dry || state.active?.kind === "space" ? this.spaceSurvey(true) : null;
    const clearLand = space?.recommended === "clear";
    // District (space ticket 3): clearing cannot cover the dry item, so propose a new district.
    const district = this.district;
    const wantDistrict = space?.recommended === "district";
    const districtItem = space?.short.map(entry => entry.item.toLowerCase()).join(" and ") ?? "";
    // Camp growth: what the camp is short of, once the drive is stored.
    const campBuilding = this.campBuilding();
    const campPlan = state.startedTick !== null && food.margin >= 5 ? this.campPlan(food) : null;
    // Trade (M5 ticket 3): sell surplus above reserves, buy what the crew needs new land for.
    const market = this.market;
    const wantTrade = space?.recommended === "trade";
    const surplus = state.startedTick !== null ? this.tradeSurplus() : [];
    const surplusText = surplus.map(entry => this.tradeUnits(entry.count, entry.item)).join(", ");
    const tradeFresh = market.caravan.visits !== (state.tradeVisit ?? 0);
    const tradePlan = state.startedTick !== null && tradeFresh ? this.tradePlan(dry && space ? space.short : []) : null;
    const tradeOrders = tradePlan ? [...tradePlan.sells, ...tradePlan.buys] : [];
    const wantPost = !market.post && surplus.length > 0 && this.campAffordable(TRADE_POST_COST);
    // Trade goods (M5 ticket 5): spare hands make boards and alloy to sell while deposits last.
    const goods = this.updateTradeGoods(state.startedTick !== null && !urgent && !blocked && food.margin >= 5
      && (!state.active || GOODS_GOALS.includes(state.active.kind)));
    const goodsText = Object.keys(goods).filter(item => goods[item]).map(item => item.toLowerCase()).join(" and ");
    // Forestry: tree seeds kept from felled stands, and open ground to plant them in.
    const replantPlan = state.startedTick !== null && food.margin >= 5 ? this.forestryPlan() : null;
    const planting = this.plantingJobs().length;
    const choices = [
      { action: "Use existing rations or forage", feasible: food.stock + food.farmFood + food.berries > 0,
        reason: "Use reachable food and keep tending the current crop." },
      { action: "Clear or reroute output", feasible: free > 0 && reachableOutputs.length > 0 || alternate,
        reason: alternate || free > 0 && reachableOutputs.length > 0 ? "Use reachable space in an existing pile."
          : waitingCarrier ? "No alternate pile has both an open route and room for this cargo."
            : "No route with free capacity for waiting output." },
      { action: "Build another stockpile", feasible: buildAllowed && !urgent,
        reason: !sustained ? "No sustained capacity bottleneck." : plannedWithdrawal ? "A reserved withdrawal will free slots."
          : !budget ? "Need reachable, unreserved wood and stone."
            : this.tick < state.storageCooldown ? "Allow the most recent capacity change to settle."
              : this.extraPiles.some(pile => !pile.inventory) ? "A stockpile is already being built."
                : urgent ? "Food work takes priority." : "Check a clear, reachable footprint for 24 additional slots." },
      { action: "Move to the next wood stand", feasible: !!yieldTarget,
        reason: yieldTarget ? `The stand being cut is nearly exhausted (${shortWood.remaining} left). The next stand at ${yieldTarget.tile.join(",")} has ${yieldTarget.remaining} wood.`
          : yieldWait ? "A wood stand outside reach still has stock. The crew waits for approval to expand."
            : "No wood stand needs replacing yet." },
      { action: "Relieve resource pressure", feasible: kitsPossible && !blocked && !urgent,
        reason: dry ? PRESSURE_DRY : !owedKits ? "No tool kits are owed."
          : pressureWhy },
      { action: "Clear land", feasible: clearLand && !blocked && !urgent,
        reason: !dry ? "Land is not short." : clearLand ? this.spaceWhy(space) : space.options[1].reason },
      { action: "Propose a new district", feasible: wantDistrict && !blocked && !urgent
        && (!district || district.status === "staging" || district.status === "declined" && this.tick >= district.restUntil),
        reason: !wantDistrict ? (dry ? "Clearing land near camp covers the shortfall." : "Land is not short.")
          : district ? `A ${district.edge} edge district is ${SPACE_DISTRICT_STATES[district.status]}.`
            : `Clearing gives no ${districtItem}. Stage a waystation kit and ask the operator.` },
      { action: "Trade with the caravan", feasible: (wantPost || tradeOrders.length > 0) && !blocked && !urgent,
        reason: market.post?.status !== "commissioned"
          ? (wantPost ? `${surplusText} above reserves to sell. Build a trade post at the map edge.`
            : market.post ? "The trade post is going up." : surplus.length ? "No wood and stone to spare for a trade post."
              : "Nothing in storage is above its reserves to sell.")
          : market.caravan.status !== "camped" ? "The caravan is away."
            : !tradeFresh ? "The crew has traded with this caravan already."
              : tradeOrders.length ? tradeOrders.map(entry => entry.why).join(" ")
                : "Nothing is above its reserves to sell, and nothing short fits the budget." },
      { action: "Grow the camp", feasible: Boolean(campPlan) && !blocked && !urgent && (this.tick >= (state.campCooldown ?? 0) || Boolean(campPlan.blueprint)),
        reason: campBuilding ? `${campBuilding.id} is under way.` : campPlan ? campPlan.why
          : this.tick < (state.campCooldown ?? 0) ? "Letting the last camp building settle." : "Storage has room, food keeps pace with the crew, and there is not yet enough to spare for a newcomer." },
      { action: "Replant felled stands", feasible: Boolean(replantPlan) && !blocked && !urgent && this.tick >= (state.replantCooldown ?? 0),
        reason: replantPlan ? replantPlan.why : planting ? `${planting} seed${planting === 1 ? " is" : "s are"} going in.`
          : !this.forestry.seeds ? "No tree seeds are kept. A felled stand sometimes leaves some."
            : "No open timber ground near the old stands to plant in." },
      { action: "Set a growth target", feasible: !yieldTarget && !yieldWait && food.margin >= 5 && !blocked && !urgent,
        reason: this.farm?.harvests < 6 ? "Raise food output." : "Raise alloy output." },
      { action: "Keep up routine work", feasible: true, reason: goodsText
        ? `Tend the farm, hold materials for known demand, and make ${goodsText} to sell to the caravan.`
        : "Tend the farm and hold materials for known demand." },
    ];
    // Stakes ticket 2: Lift spirits (frontier/morale.js). Only with stakes on, so older decisions keep their choices.
    const spirits = this.spiritsPlan();
    if (this.stakesOn()) choices.splice(choices.findIndex(choice => choice.action === "Trade with the caravan"), 0,
      { action: "Lift spirits", feasible: Boolean(spirits) && !blocked && !urgent && this.tick >= (state.spiritsCooldown ?? 0),
        reason: spirits ? spirits.why : "Everyone is content." });
    // Stakes ticket 4: a forecast cold night is shown here with what the pit holds; the pit burns the extra batch itself (coldNightBatches).
    const forecast = this.stakesForecast();
    if (forecast?.phase === "forecast") choices.splice(choices.findIndex(choice => choice.action === "Trade with the caravan"), 0,
      { action: "Prepare for the cold night", feasible: forecast.spare < forecast.need, reason: forecast.why });
    // Stakes ticket 5: the dust storm, the pit fire and the blight. Each row is information; the sim already acts on it
    // (far trips close, the first free worker puts the fire out, the harvest comes in at half).
    for (const more of this.moreForecasts()) choices.splice(choices.findIndex(choice => choice.action === "Trade with the caravan"), 0,
      { action: more.kind === "dust-storm" ? "Wait out the dust storm" : more.kind === "pit-fire" ? "Put out the pit fire" : "Brace for blight",
        feasible: more.phase !== "active" || more.kind === "pit-fire", reason: more.why });
    const evidence = { carried, reachableFood: food.stock + food.farmFood, berries: food.berries, margin: food.margin,
      harvestTick: this.farm?.readyTick ?? null, pending, free, blockedFor: state.blockedSince === null ? 0 : this.tick - state.blockedSince };
    // Operator voice: a "hold off" answer rests a goal kind, and a "do this first" answer steers
    // the crew to one kind for a while (frontier/questions.js). With no answers given, neither is
    // set and the choices below are exactly as before.
    // Operator voice ticket 2: a pinned priority (frontier/questions.js) opens its goal ahead of the other growth goals and
    // ignores that goal's rest. It ranks below every shortage goal (food, jams, wood, kits, land), which never wait for it.
    // While the pinned goal has work to open with, the other growth goals wait; with none pinned, nothing changes.
    const pin = this.pinGoalKind();
    // `early` ignores the rest a goal kind takes after it closes (the quiet-day question asks about it).
    const openable = (kind, early) => !blocked && !urgent && (kind === "pressure"
      ? kitsPossible && !yieldWait && food.margin >= 5 && (early || this.tick >= (state.pressureCooldown ?? 0))
      : kind === "space" ? dry && clearLand && food.margin >= 5
        : kind === "camp" ? Boolean(campPlan) && !yieldTarget && !yieldWait && (early || this.tick >= (state.campCooldown ?? 0) || Boolean(campPlan.blueprint))
          : kind === "ambition" && !yieldTarget && !yieldWait && food.margin >= 5
            && (early || this.tick >= (state.ambitionCooldown ?? 0)) && this.growthWorkAvailable());
    const pinHeld = kind => pinReady && pin !== kind && PIN_OUTRANKED.includes(kind);
    const pinReady = pin === null || this.questionHeld(pin) ? false : pin === "trade" ? (wantPost || tradeOrders.length > 0) && !yieldTarget && !yieldWait && food.margin >= 5 && !blocked && !urgent
      : pin === "replant" ? Boolean(replantPlan) && !yieldTarget && !yieldWait && !blocked && !urgent : openable(pin, true);
    const held = kind => this.questionHeld(kind) || pinHeld(kind);
    const canOpen = (kind, early = false) => !held(kind) && openable(kind, early || kind === pin);
    const setDecision = (chosen, why) => {
      state.decision = { tick: this.tick, trigger, chosen, why, evidence, choices };
      // Pitch step 4: a goal keeps the reason it was opened with, and a growth goal also the
      // wood, ore and power facts behind it, so the history can say why each choice was made.
      const goal = state.active;
      if (goal && goal.startedTick === this.tick && goal.why === undefined) {
        goal.why = why;
        if (GROWTH_GOALS.includes(goal.kind)) goal.basis = this.growthBasis();
        if (goal.answer === undefined) this.askAboutGoal(goal, canOpen);
      }
      this.askDaily(canOpen, chosen === "wait" && !dry);
    };
    const start = kind => {
      state.active = { id: state.nextId++, kind, startedTick: this.tick, targetPile: null, delivered: 0, evidence, choices };
      this.takeSteer(state.active);
    };

    if (state.active?.kind === "food" && carried >= 4 && !hungry) this.finishFollowOn("Replenished the crew's carried food reserve.");
    if (state.active?.kind === "logistics" && !blocked
      && (!state.active.targetPile || this.pile(state.active.targetPile)?.inventory
        && (state.active.delivered || !pending && !inFlight.length))) {
      this.finishFollowOn(state.active.targetPile ? "Commissioned a stockpile and restored output capacity."
        : "Cleared the delivery bottleneck using existing capacity or an open route.");
    }
    if (urgent && (hungry || this.tick >= state.foodCooldown || state.active?.kind === "food")) {
      if (state.active?.kind === "logistics" && !state.active.targetPile) this.finishFollowOn("Deferred while the crew replenishes food.");
      if (["ambition", "wood-yield", "pressure", "space", "district", "camp", "trade", "replant", "spirits"].includes(state.active?.kind)) state.active = null;
      if (!state.active) start("food");
      setDecision("food", choices[0].feasible ? "Replenish food using reachable reserves or forage."
        : "Waiting for a reachable harvest or food route.");
      return;
    }
    if (!state.active && blocked) start("logistics");
    if (["ambition", "pressure", "space", "district", "camp", "trade", "replant", "spirits"].includes(state.active?.kind) && blocked) {
      state.active = null;
      start("logistics");
    }
    // A growth target is a standing intent, not a hidden production order. It closes when the
    // crew has finished the work the line still owes it, instead of staying open forever and
    // parking all four workers on a label with nothing behind it (which is what used to happen
    // once the drive was stored). No production target is changed to make it happen.
    if (state.active?.kind === "ambition" && !this.workers.some(({ job }) => job)) {
      const lineOwesWork = Object.values(this.industry).some(site => site && site.status === "commissioned"
        && site.batches < this.industryBatchTarget(site.kind));
      const cropDue = this.farm?.crop === "ready" || (this.farm?.status === "supplying" && this.farm.staged.Wood < FARM_COST.Wood);
      if (!lineOwesWork && !cropDue) {
        // Rest the closed target for a while, or it opens again on the next check and the
        // history fills with identical entries. A later shortage (food, a jam, a short stand)
        // still preempts the rest.
        state.ambitionCooldown = this.tick + this.urgencyTicks(AMBITION_REST);
        // A met target is growth: it raises the spare-kit floor (spareKitFloor), which is what
        // gives the pressure goal below standing work once the drive is stored.
        state.growthLevel = Math.max(state.growthLevel ?? 0, this.farm?.harvests < 6 ? 1 : 2);
        this.finishFollowOn("Output targets met. Upkeep is sufficient, so the growth goal closed.");
      }
    }
    if (state.active?.kind === "logistics") {
      if (state.active.targetPile) {
        setDecision("expand", this.pile(state.active.targetPile)?.inventory ? "Clear waiting output through the new stockpile."
          : "Stage materials and commission the extra stockpile.");
        return;
      }
      if (buildAllowed && !urgent) {
        const sponsor = this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48);
        const site = sponsor && this.chooseFootprint("expansion", reachableOutputs.map(output => output.entrance));
        if (site) {
          state.active.targetPile = this.placeStockpile(sponsor, site, "Station output repeatedly waited for storage. A new stockpile adds 24 reachable slots.");
          setDecision("expand", "Build a stockpile to clear sustained output backpressure.");
          return;
        }
        choices[2].feasible = false;
        choices[2].reason = sponsor ? "No clear reachable site preserves the loading routes." : "Waiting for an available sponsor.";
      }
      setDecision("clear", waitingCarrier ? "Try an alternate stockpile. Retain cargo while routes are blocked."
        : jam ? "Wait for existing storage to free up before adding capacity." : "Wait for an accessible output route.");
      return;
    }
    if (state.active?.kind === "food") {
      setDecision("food", "Replenish the crew's carried food reserve.");
      return;
    }
    // Wood yield: move to the next wood stand when the current one runs short.
    if (state.active?.kind === "wood-yield") {
      if (yieldTarget) {
        setDecision("wood-yield", `Gather wood at ${yieldTarget.tile.join(",")} (${yieldTarget.remaining} left).`);
        const gatherer = this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48
          && this.route(worker.tile, yieldTarget.tile) !== null);
        if (gatherer) {
          gatherer.job = { stage: "gather", purpose: "wood-yield", item: "Wood", count: 3, node: yieldTarget.id, work: 0 };
        }
        return;
      }
      if (yieldWait) {
        setDecision("wood-yield", "A wood stand outside reach still has stock. The crew waits.");
        return;
      }
      state.active = null;
    }
    if (!state.active && yieldTarget) {
      start("wood-yield");
      setDecision("wood-yield", `The stand being cut is nearly exhausted (${shortWood.remaining} left). Move to ${yieldTarget.tile.join(",")} (${yieldTarget.remaining} wood).`);
      return;
    }
    // Lift spirits (Stakes ticket 2): ranks below food, a blocked delivery and a short wood stand, above
    // the growth goals: an open growth target steps aside, and other goals open only once it closes.
    // It closes when everyone is Content again, or after SPIRITS_MAX_DAYS, then rests.
    if (state.active?.kind === "spirits") {
      if (spirits && this.tick - state.active.startedTick < SPIRITS_MAX_DAYS * this.dayTicks() * 60) {
        setDecision("spirits", spirits.why);
        return;
      }
      state.spiritsCooldown = this.tick + Math.round(SPIRITS_REST_DAYS * this.dayTicks() * 60);
      this.finishFollowOn(spirits ? `Spirits are still low (${spirits.names.join(", ")}). The crew carries on and tries again later.`
        : "Spirits lifted. Everyone is content again.");
    }
    if ((!state.active || state.active.kind === "ambition") && spirits && this.tick >= (state.spiritsCooldown ?? 0)) {
      if (state.active) this.finishFollowOn("Set aside: the crew needs a lift first.");
      start("spirits");
      setDecision("spirits", spirits.why);
      return;
    }
    // Camp growth: the goal stays open while its building goes up. Tool kits, cleared land and a
    // district still come first; the half-built site stays where it is and spare hands finish it.
    if (state.active?.kind === "camp") {
      const site = this.campSite(state.active.site);
      const done = site && (site.status === "commissioned" && (site.kind || site.inventory));
      const preempt = kitsPossible && !yieldWait && this.tick >= (state.pressureCooldown ?? 0) || dry && (clearLand || wantDistrict);
      if (done || !site) {
        state.campCooldown = this.tick + Math.round(this.dayTicks() * 60 * CAMP_REST_DAYS);
        this.finishFollowOn(!site ? "No clear site was found. The camp waits." : site.kind === "field"
          ? `Dug ${site.id}. Each harvest now gives ${FARM_YIELD + this.fieldYield()} crops.`
          : site.kind === "cabin" ? `Built ${site.id}: shelter ${this.cabins.indexOf(site) + 1} is now a brick cabin.`
          : site.kind === "shelter" ? `Built ${site.id}. ${FRONTIER_SETTLERS[this.shelters.indexOf(site)][0]} joined; the crew is ${this.workers.length}.`
          : `Commissioned ${site.id}. Storage now has ${this.piles().filter(pile => pile.inventory).length * STOCKPILE_CAPACITY} slots.`);
      } else if (preempt) {
        this.finishFollowOn(`Paused for ${dry ? "new land" : "tool kits"}. ${site.id} stays staged and spare hands finish it.`);
      } else {
        setDecision("camp", state.active.why ?? `Build ${site.id}.`);
        return;
      }
    }
    // Replant: plant the tree seeds kept while there is ground for them. Anything above it (tool
    // kits, new land, a district, trade, the camp's next building) closes it; seeds already going in are
    // still planted.
    if (state.active?.kind === "replant") {
      const preempt = kitsPossible && !yieldWait && this.tick >= (state.pressureCooldown ?? 0) || dry && (clearLand || wantDistrict)
        || campPlan && (this.tick >= (state.campCooldown ?? 0) || campPlan.blueprint) && !pinHeld("camp") || (wantPost || tradeOrders.length > 0) && !pinHeld("trade");
      if (preempt || !planting && !replantPlan) {
        state.replantCooldown = this.tick + Math.round(this.dayTicks() * 60 * FORESTRY_REST_DAYS);
        const planted = this.groves().filter(node => node.planted >= state.active.startedTick).length;
        const going = planting ? `, ${planting} going in` : "";
        this.finishFollowOn(preempt ? `Paused for ${dry ? "new land" : kitsPossible ? "tool kits" : campPlan ? "the camp's next building" : "trade with the caravan"}: ${planted} planted${going}, ${this.forestry.seeds} kept for later.`
          : planted ? `Planted ${planted} tree seed${planted === 1 ? "" : "s"}. Each grows into a stand of ${GROVE_WOOD} wood in about ${GROVE_GROW_DAYS} days.`
            : "No open ground was found for the seeds. They are kept for later.");
      } else {
        setDecision("replant", state.active.why ?? replantPlan.why);
        return;
      }
    }
    // Pressure: keep the camp's tool kits stocked. It ranks below wood yield and above growth,
    // closes once no kit is owed, and then rests for a sim day so it opens at most once a day.
    // A shortage with nothing in reach to cover it does not open a goal: the crew needs new land.
    if (state.active?.kind === "pressure") {
      if (owedKits > 0 && kitsPossible) {
        setDecision("pressure", pressureWhy);
        return;
      }
      state.pressureCooldown = this.tick + this.dayTicks() * 60;
      this.finishFollowOn(dry ? PRESSURE_DRY : "Tool kits restocked. The pressure goal closed.");
    }
    if (!state.active && canOpen("pressure")) {
      start("pressure");
      setDecision("pressure", pressureWhy);
      return;
    }
    // Space: clear land while the kits owed cannot be made from what is in reach. It closes as
    // soon as cleared ground makes them possible, and the pressure goal takes over the gathering.
    if (state.active?.kind === "space") {
      if (dry && clearLand) {
        setDecision("space", this.spaceWhy(space));
        return;
      }
      this.finishFollowOn(dry ? PRESSURE_DRY : "Cleared land covers the kits owed. The space goal closed.");
    }
    if (!state.active && canOpen("space")) {
      start("space");
      setDecision("space", this.spaceWhy(space));
      return;
    }
    // District: stage the waystation kit at the edge, then wait for the operator. The goal is
    // open only while the crew is staging; awaiting, declined and approved are waits, so the
    // pressure goal can still take over whenever kits become makeable again.
    const kitPayable = () => this.district?.status !== "staging" || this.campAffordable(Object.fromEntries(Object.entries(WAYSTATION_COST)
      .map(([item, count]) => [item, Math.max(0, count - this.district.site.staged[item] - this.districtClaims(item))])));
    const stagingWhy = () => `Stage the waystation kit on the ${this.district.edge} edge (${this.districtCard().kit}). ${this.district.reason}`;
    if (state.active?.kind === "district") {
      if (this.districtStaged() && food.ready) {
        this.district.status = "awaiting";
        this.note("district-ready", this.districtSponsor(), { edge: this.district.edge });
        this.say(this.district.site.sponsor, `The waystation kit is staged on the ${this.district.edge} edge. We are ready to open a new district when you approve.`);
        this.finishFollowOn("Staged the waystation kit. The proposal waits for the operator.");
      } else if (wantTrade) {
        // M5 ticket 5: credits earned from goods buy the shortfall, so staging steps aside.
        this.finishFollowOn("Set aside: buying from the caravan covers the shortfall. The waystation kit stays where it is.");
      } else if (!kitPayable()) {
        // Nothing in storage or reach pays the rest of the kit, so staging would hold the crew forever.
        this.finishFollowOn("Paused: nothing in storage or reach pays the rest of the waystation kit. It stays where it is.");
      } else if (wantDistrict || this.district.status === "staging" && dry) {
        setDecision("district", stagingWhy());
        return;
      } else this.finishFollowOn("Land is no longer short. The waystation kit stays where it is.");
    }
    if (!state.active && wantDistrict && food.margin >= 5 && !blocked && !urgent && (this.district?.status !== "staging" || kitPayable())) {
      if (district?.status === "declined" && this.tick >= district.restUntil) {
        Object.assign(district, { status: this.districtStaged() ? "awaiting" : "staging", decidedTick: null, restUntil: null });
        if (district.status === "awaiting") this.say(district.site.sponsor, `Land is still short. The ${district.edge} edge waystation kit is staged; we ask again to open a new district.`);
      }
      if (!district && this.proposeDistrict(space.short[0].item,
        `No ${districtItem} is left in reach, and clearing land near camp gives none.`) || this.district?.status === "staging") {
        start("district");
        setDecision("district", stagingWhy());
        return;
      }
    }
    // Trade (M5 ticket 3): first the post, then once per caravan visit the orders. The goal stays
    // open until its orders have closed and their shipments are hauled. The orders themselves
    // stand on the book and can be cancelled by the operator at any time.
    if (state.active?.kind === "trade") {
      const goal = state.active;
      if (goal.stage === "post") {
        if (market.post?.status === "commissioned") this.finishFollowOn("Built the trade post. A caravan can camp there now.");
        else if (!market.post) this.finishFollowOn("No edge site was found for a trade post.");
        else {
          setDecision("trade", goal.why ?? "Build the trade post.");
          return;
        }
      } else if (market.orders.some(order => goal.orders.includes(order.id)) || market.shipments.length > 0) {
        setDecision("trade", goal.why ?? "Trade with the caravan.");
        return;
      } else this.finishFollowOn(this.tradeOutcome(goal.orders));
    }
    // Since M5 ticket 5 it ranks above a growth target, like camp growth, so goods made to sell
    // are sold: an open ambition goal steps aside for it.
    if ((!state.active || state.active.kind === "ambition") && (wantPost || tradeOrders.length > 0) && !pinHeld("trade")
      && !yieldTarget && !yieldWait && food.margin >= 5 && !blocked && !urgent) {
      const setAside = () => {
        if (state.active) this.finishFollowOn("Set aside: there are goods to sell to the caravan first.");
      };
      if (wantPost) {
        const why = `${surplusText} above reserves to sell. A trade post at the map edge lets the caravan buy it.`;
        if (this.requestTradePost(why)) {
          setAside();
          start("trade");
          Object.assign(state.active, { stage: "post", orders: [] });
          setDecision("trade", why);
          return;
        }
      } else {
        const why = tradeOrders.map(entry => entry.why).join(" ").slice(0, 600);
        setAside();
        start("trade");
        state.tradeVisit = market.caravan.visits;
        Object.assign(state.active, { stage: "orders", orders: this.placeTradeOrders(tradePlan) });
        setDecision("trade", why);
        return;
      }
    }
    // Camp growth: with nothing wrong and spare hands, build what the camp is short of.
    // It ranks above a growth target, so an open ambition goal steps aside for it.
    // An operator blueprint opens it even through a hold or a rest: the operator asked for it.
    if ((!state.active || state.active.kind === "ambition") && (canOpen("camp") || campPlan?.blueprint && openable("camp", true))) {
      const sponsor = this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48);
      const id = sponsor ? this.proposeCamp(sponsor, campPlan) : null;
      if (id) {
        if (state.active) this.finishFollowOn("Set aside: the camp has room to grow first.");
        start("camp");
        state.active.site = id;
        if (campPlan.blueprint) state.active.answer = "The operator ordered it.";
        setDecision("camp", campPlan.why);
        return;
      }
    }
    // Replant: with nothing else to build, plant the tree seeds kept from felled stands. Like camp
    // growth it ranks above a growth target, so an open ambition goal steps aside for it.
    if ((!state.active || state.active.kind === "ambition") && replantPlan && !yieldTarget && !yieldWait && !blocked && !urgent
      && !pinHeld("replant") && (this.tick >= (state.replantCooldown ?? 0) || pin === "replant")) {
      if (state.active) this.finishFollowOn("Set aside: there are tree seeds to plant first.");
      start("replant");
      setDecision("replant", replantPlan.why);
      return;
    }
    // Ambition: a measurable growth target when nothing is wrong. It buys real batches, and it
    // is taken once per shortfall. Re-opening it every 120 ticks after it is met turned the
    // colony into a churn of goals with no work, so a met target rests until a later shortage
    // (an empty alloy store) makes another one worth taking.
    // Only open a growth target when it hands the crew something to do. A target that opens
    // with no work behind it closes again within a couple of ticks and only fills the goal
    // history, which is exactly the stall this replaced.
    if (!state.active && canOpen("ambition")) {
      start("ambition");
      setDecision("ambition", this.ambitionWhy());
      return;
    }
    if (state.active?.kind === "ambition") {
      setDecision("ambition", this.ambitionWhy());
      return;
    }
    const districtWait = { awaiting: DISTRICT_WAITING, declined: DISTRICT_RESTING, approved: DISTRICT_APPROVED, open: DISTRICT_OPEN_DRY }[this.district?.status];
    setDecision("wait", dry ? (wantTrade ? TRADE_WAITING : districtWait ?? PRESSURE_DRY)
      : "Routine upkeep is sufficient. No sustained shortage or delivery bottleneck justifies a project.");
  }

  // The wood, ore and power facts a growth choice rests on, in one line, from the pressure ledger:
  // "Wood 5 owed, 0 on hand, 49 in reach (needs gathering). Ore none owed, 0 on hand, 0 in reach. Power no load, 3 charcoal held."
  growthBasis() {
    return this.pressureLedger().map(row => {
      if (row.id !== "power") {
        return `${row.label} ${row.demand > 0 ? `${row.demand} owed` : "none owed"}, ${row.onHand} on hand, ${row.inReach} in reach${row.demand > 0 ? ` (${row.stateLabel})` : ""}.`;
      }
      const held = (this.power.generator?.fuel ?? 0) + row.spareCharcoal;
      if (row.state === "absent") return "Power: no generator.";
      if (row.state === "no-load") return `Power no load, ${held} charcoal held.`;
      return `Power ${row.loadW} W, ${row.coverDays.toFixed(1)} days of fuel${row.state === "short" ? " (under a day)" : ""}.`;
    }).join(" ");
  }

  // "2 kits owed (1 for worn tools, 1 under the spare floor of 2). Ore owed 3, 2 on hand, 9 in reach."
  pressureWhy(kits) {
    const worn = this.fabrication.toolsWorn ? this.workers.filter(worker => !worker.cargo.Tools).length : 0;
    const floor = this.spareKitFloor();
    const parts = [worn && `${worn} for worn tools`, floor && `the spare floor of ${floor}`].filter(Boolean).join(", ");
    const rows = this.pressureLedger().filter(row => row.id !== "power" && row.demand > 0)
      .map(row => `${row.label} owed ${row.demand}, ${row.onHand} on hand, ${row.inReach} in reach.`);
    return [`${kits} tool kit${kits === 1 ? "" : "s"} owed${parts ? ` (${parts})` : ""}.`, ...rows].join(" ");
  }

  goalComplete() {
    return this.stored("Drive assemblies") > 0
      && (!this.fabrication.spareRequested || this.stored("Tool kits") > 0 || this.fabrication.kitsUsed > 0)
      && !this.extraPiles.some(pile => !pile.inventory);
  }

  surveyForWorkshop(worker) {
    if (this.goalComplete()) return false;
    if (!this.farm || !["growing", "harvested"].includes(this.farm.crop)) return false;
    const surveyedItems = this.map.sites.furnace ? new Set(this.nodes.filter(node => Object.hasOwn(this.surveys, node.id)
      || this.workers.some(member => member.job?.stage === "survey" && member.job.node === node.id)).map(node => node.item)) : null;
    const targets = this.nodes.flatMap(node => {
      if (surveyedItems?.has(node.item) || !WORKSHOP_SURVEYS.includes(node.item) || Object.hasOwn(this.surveys, node.id)
        || this.workers.some(member => member.job?.stage === "survey" && member.job.node === node.id)) return [];
      const path = this.route(worker.tile, node.tile);
      return path === null ? [] : [{ node, distance: path.length }];
    }).sort((a, b) => a.distance - b.distance);
    if (!targets.length) return false;
    worker.job = { stage: "survey", purpose: "workshop", node: targets[0].node.id, work: 0 };
    return true;
  }

  // True when the station this operator holds has more work queued than the batch on it now.
  slotQueued(operator) {
    const { job } = operator;
    // kitDemand() already leaves out a started kit, so one owed then is a kit queued behind it.
    if (job.stage === "fabricate") return job.recipe === "replacement" ? this.kitDemand() > (job.started === true ? 0 : 1)
      : job.recipe === "fittings" && this.fabrication.batches.fittings + 1 < FITTINGS_BATCH_TARGET;
    if (job.stage === "craft") return this.bench.batches + 1 < this.boardBatchTarget();
    return this.industry[job.machine].batches + 1 < this.industryBatchTarget(job.machine);
  }

  // Every commissioned bench, pit and furnace has made what it was asked for and no kit is owed:
  // the crew is idle for want of demand, not for want of a machine.
  stationsAtTarget() {
    const stations = [["bench", this.bench], ...Object.entries(this.industry)].filter(([, site]) => site?.status === "commissioned");
    return stations.length > 0 && !this.kitDemand() && stations.every(([kind, site]) => site.batches
      >= (kind === "bench" ? this.boardBatchTarget() : this.industryBatchTarget(kind)));
  }

  waitStatus(worker) {
    if (worker.job) {
      if (this.route(worker.nextTile || worker.tile, this.jobTile(worker)) !== null) return null;
      return { reason: "blocked-route", label: worker.job.purpose.startsWith("farm") ? "Farm route blocked" : "Route blocked" };
    }
    // Stakes ticket 2: a break the Lift spirits goal gave (frontier/morale.js).
    if (this.stakesOn() && this.moraleRecords()[this.workers.indexOf(worker)].breakUntil > this.tick)
      return { reason: "resting", label: "Taking a break by the fire to lift spirits" };
    if (this.farm && !this.farmAccess(worker)) return { reason: "blocked-route", label: "Farm route blocked" };
    const farmOperator = this.workers.find(({ job }) => FARM_JOBS.includes(job?.stage));
    if (farmOperator) return { reason: "reserved-workstation", label: `${farmOperator.name} holds the farm slot`, holder: farmOperator.name };
    // Only a held slot with more work queued behind it is a reason to wait. A station that has met
    // its target is not, or every idle worker read "X holds the operator slot" while nothing was owed.
    const operator = [this.fabricationOperator("workshop"), this.benchOperator(), this.industryOperator("furnace"),
      this.industryOperator("charcoal")].find(holder => holder && this.slotQueued(holder));
    if (operator) return { reason: "reserved-workstation", label: `${operator.name} holds the operator slot`, holder: operator.name };
    const full = this.storage && this.piles().every(pile => this.stockpileFree(pile.id) <= 0);
    const output = this.bench?.output || this.industry.furnace?.output || this.farm?.food
      || countSlots(this.fabrication.output) || this.workshop?.output["Drive assemblies"];
    if (full && output) return { reason: "full-storage", label: "Stockpile full. Waiting to haul station output." };
    if (this.farm?.crop === "ready" && this.farm.food) return { reason: "farm-output", label: "Waiting for space in farm output" };
    if (worker.energy < 48 && !frontierFood(worker)) return { reason: "food", label: "Waiting for reachable food" };
    if (this.continuity.startedTick !== null || this.goalComplete()) {
      const decision = this.continuity.decision;
      // An open growth target with nothing left to make says so, instead of only naming the target.
      if (this.continuity.active) return { reason: "follow-on-goal", label: this.continuity.active.kind === "ambition"
        && this.stationsAtTarget() ? `${decision?.why} ${STATIONS_AT_TARGET}` : decision?.why ?? "Waiting for follow-on work" };
      if (!worker.cargo.Tools) return { reason: "tool-kit", label: this.stored("Tool kits")
        ? "Fetching a fresh tool kit" : "Tools worn out. Waiting for a fresh kit from the bench" };
      if (this.fabrication.spareRequested && !this.stored("Tool kits") && !this.fabrication.kitsUsed)
        return { reason: "workshop-demand", label: "Waiting for the requested spare hand-tool kit" };
      if (decision?.chosen === "wait" && (decision.why === PRESSURE_DRY || DISTRICT_WAITS.includes(decision.why)))
        return { reason: "resource-pressure", label: decision.why };
      return { reason: "routine-upkeep", label: this.stationsAtTarget() ? `Routine upkeep. ${STATIONS_AT_TARGET}` : "Routine upkeep" };
    }
    if (this.farm?.crop === "growing") {
      const seconds = Math.max(0, Math.ceil((this.farm.readyTick - this.tick) / 60));
      return { reason: "harvest", label: `Harvest ready in ${seconds} seconds`, readyTick: this.farm.readyTick };
    }
    if (this.map.sites.furnace && this.stored("Boards") >= BOARD_GOAL && !this.industry.charcoal
      && !this.industryFoodReady(this.foodReserve())) return { reason: "food-reserve", label: "Waiting for a reliable food reserve before industry" };
    if (full) return { reason: "full-storage", label: "Stockpile full" };
    if (this.industry.furnace?.status === "commissioned" && this.industry.furnace.batches < this.industryBatchTarget("furnace")) {
      return { reason: "furnace-supply", label: this.industryView("furnace").waiting };
    }
    if (this.workshop) return { reason: "workshop-demand", label: this.workshopView().waiting };
    return { reason: "assigned-or-unavailable", label: "Waiting for unclaimed work or supplies" };
  }
});
