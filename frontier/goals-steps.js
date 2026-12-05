"use strict";

// Goal steps: reassessColony (frontier/goals.js) runs these in rank order. Each takes the shared facts
// and helpers `g` and returns true once it has made the decision, which ends the check.
frontierMixin(FrontierColony, class {
  // Food first: close a met food or logistics goal; a hungry or short crew drops any growth goal for food.
  goalsFood(g) {
    const { state, carried, hungry, urgent, pending, inFlight, blocked, choices, setDecision, start } = g;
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
      return true;
    }
  }

  // A blocked delivery opens logistics, and a growth goal steps aside for it.
  goalsBlocked(g) {
    const { state, blocked, start } = g;
    if (!state.active && blocked) start("logistics");
    if (["ambition", "pressure", "space", "district", "camp", "trade", "replant", "spirits"].includes(state.active?.kind) && blocked) {
      state.active = null;
      start("logistics");
    }
  }

  // A growth target is a standing intent, not a hidden production order. It closes when the
  // crew has finished the work the line still owes it, instead of staying open forever and
  // parking all four workers on a label with nothing behind it (which is what used to happen
  // once the drive was stored). No production target is changed to make it happen.
  goalsAmbitionDone(g) {
    const { state } = g;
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
  }

  // An open logistics or food goal keeps the decision: clear the jam, or build a stockpile when it lasts.
  goalsLogistics(g) {
    const { state, urgent, waitingCarrier, reachableOutputs, jam, buildAllowed, choices, setDecision } = g;
    if (state.active?.kind === "logistics") {
      if (state.active.targetPile) {
        setDecision("expand", this.pile(state.active.targetPile)?.inventory ? "Clear waiting output through the new stockpile."
          : "Stage materials and commission the extra stockpile.");
        return true;
      }
      if (buildAllowed && !urgent) {
        const sponsor = this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48);
        const site = sponsor && this.stockpileSite(reachableOutputs.map(output => output.entrance));
        if (site) {
          state.active.targetPile = this.placeStockpile(sponsor, site, "Station output repeatedly waited for storage. A new stockpile adds 24 reachable slots.");
          setDecision("expand", "Build a stockpile to clear sustained output backpressure.");
          return true;
        }
        choices[2].feasible = false;
        choices[2].reason = sponsor ? "No clear reachable site preserves the loading routes." : "Waiting for an available sponsor.";
      }
      setDecision("clear", waitingCarrier ? "Try an alternate stockpile. Retain cargo while routes are blocked."
        : jam ? "Wait for existing storage to free up before adding capacity." : "Wait for an accessible output route.");
      return true;
    }
    if (state.active?.kind === "food") {
      setDecision("food", "Replenish the crew's carried food reserve.");
      return true;
    }
  }

  // Wood yield: move to the next wood stand when the current one runs short.
  goalsWoodYield(g) {
    const { state, shortWood, yieldTarget, yieldWait, setDecision, start } = g;
    if (state.active?.kind === "wood-yield") {
      if (yieldTarget) {
        setDecision("wood-yield", `Gather wood at ${yieldTarget.tile.join(",")} (${yieldTarget.remaining} left).`);
        // The wood goes to the main stockpile: hand the trip out only while it has room (stockpileFree counts wood-yield trips).
        const gatherer = this.stockpileFree() >= 3 && this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48
          && this.route(worker.tile, yieldTarget.tile) !== null);
        if (gatherer) {
          gatherer.job = { stage: "gather", purpose: "wood-yield", item: "Wood", count: 3, node: yieldTarget.id, work: 0 };
        }
        return true;
      }
      if (yieldWait) {
        setDecision("wood-yield", "A wood stand outside reach still has stock. The crew waits.");
        return true;
      }
      state.active = null;
    }
    if (!state.active && yieldTarget) {
      start("wood-yield");
      setDecision("wood-yield", `The stand being cut is nearly exhausted (${shortWood.remaining} left). Move to ${yieldTarget.tile.join(",")} (${yieldTarget.remaining} wood).`);
      return true;
    }
  }

  // Lift spirits (Stakes ticket 2): ranks below food, a blocked delivery and a short wood stand, above
  // the growth goals: an open growth target steps aside, and other goals open only once it closes.
  // It closes when everyone is Content again, or after SPIRITS_MAX_DAYS, then rests.
  goalsSpirits(g) {
    const { state, spirits, setDecision, start } = g;
    if (state.active?.kind === "spirits") {
      if (spirits && this.tick - state.active.startedTick < SPIRITS_MAX_DAYS * this.dayTicks() * 60) {
        setDecision("spirits", spirits.why);
        return true;
      }
      state.spiritsCooldown = this.tick + Math.round(SPIRITS_REST_DAYS * this.dayTicks() * 60);
      this.finishFollowOn(spirits ? `Spirits are still low (${spirits.names.join(", ")}). The crew carries on and tries again later.`
        : "Spirits lifted. Everyone is content again.");
    }
    if ((!state.active || state.active.kind === "ambition") && spirits && this.tick >= (state.spiritsCooldown ?? 0)) {
      if (state.active) this.finishFollowOn("Set aside: the crew needs a lift first.");
      start("spirits");
      setDecision("spirits", spirits.why);
      return true;
    }
  }

  // Camp growth: the goal stays open while its building goes up. Tool kits, cleared land and a
  // district still come first; the half-built site stays where it is and spare hands finish it.
  goalsCampActive(g) {
    const { state, yieldWait, kitsPress, dry, clearLand, wantDistrict, setDecision } = g;
    if (state.active?.kind === "camp") {
      const site = this.campSite(state.active.site);
      const done = site && (site.status === "commissioned" && (site.kind || site.inventory));
      const preempt = kitsPress && !yieldWait && this.tick >= (state.pressureCooldown ?? 0) || dry && (clearLand || wantDistrict);
      if (done || !site) {
        state.campCooldown = this.tick + Math.round(this.dayTicks() * 60 * CAMP_REST_DAYS);
        this.finishFollowOn(!site ? "No clear site was found. The camp waits." : site.kind === "field"
          ? `Dug ${site.id}. Each harvest now gives ${FARM_YIELD + this.fieldYield()} crops.`
          : site.kind === "cabin" ? `Built ${site.id}: shelter ${this.cabins.indexOf(site) + 1} is now a brick cabin.`
          : site.kind === "bunkhouse" ? `Built ${site.id}: ${BUNK_BEDS} beds for settlers to walk in to.`
          : site.kind === "shelter" && this.householdsOn() ? `Built ${site.id}: a bed for the next settler to walk in to.`
          : site.kind === "shelter" ? `Built ${site.id}. ${FRONTIER_SETTLERS[this.shelters.indexOf(site)][0]} joined; the crew is ${this.workers.length}.`
          : `Commissioned ${site.id}. Storage now has ${this.piles().filter(pile => pile.inventory).length * STOCKPILE_CAPACITY} slots.`);
      } else if (preempt) {
        this.finishFollowOn(`Paused for ${dry ? "new land" : "tool kits"}. ${site.id} stays staged and spare hands finish it.`);
      } else {
        setDecision("camp", state.active.why ?? `Build ${site.id}.`);
        return true;
      }
    }
  }

  // Replant: plant the tree seeds kept while there is ground for them. Anything above it (tool
  // kits, new land, a district, trade, the camp's next building) closes it; seeds already going in are
  // still planted.
  goalsReplantActive(g) {
    const { state, yieldWait, kitsPress, dry, clearLand, wantDistrict, campPlan, tradeOrders, wantPost,
      replantPlan, planting, pinHeld, setDecision } = g;
    if (state.active?.kind === "replant") {
      const preempt = kitsPress && !yieldWait && this.tick >= (state.pressureCooldown ?? 0) || dry && (clearLand || wantDistrict)
        || campPlan && (this.tick >= (state.campCooldown ?? 0) || this.campRush(campPlan)) && !pinHeld("camp") || (wantPost || tradeOrders.length > 0) && !pinHeld("trade");
      if (preempt || !planting && !replantPlan) {
        state.replantCooldown = this.tick + Math.round(this.dayTicks() * 60 * FORESTRY_REST_DAYS);
        const planted = this.groves().filter(node => node.planted >= state.active.startedTick).length;
        const going = planting ? `, ${planting} going in` : "";
        this.finishFollowOn(preempt ? `Paused for ${dry ? "new land" : kitsPress ? "tool kits" : campPlan ? "the camp's next building" : "trade with the caravan"}: ${planted} planted${going}, ${this.forestry.seeds} kept for later.`
          : planted ? `Planted ${planted} tree seed${planted === 1 ? "" : "s"}. Each grows into a stand of ${this.groveWood()} wood in about ${this.coppiceOn() ? COPPICE_GROW_DAYS : GROVE_GROW_DAYS} day${this.coppiceOn() ? "" : "s"}.`
            : "No open ground was found for the seeds. They are kept for later.");
      } else {
        setDecision("replant", state.active.why ?? replantPlan.why);
        return true;
      }
    }
  }

  // Pressure: keep the camp's tool kits stocked. It ranks below wood yield and above growth,
  // closes once no kit is owed, and then rests for a sim day so it opens at most once a day.
  // A shortage with nothing in reach to cover it does not open a goal: the crew needs new land.
  goalsPressure(g) {
    const { state, owedKits, kitsPress, dry, pressureWhy, canOpen, setDecision, start, tradeOrders } = g;
    // M6.5 Relay ticket 10: the relay's buys from a camped caravan go first (goalsTrade sets this goal aside).
    if (state.active?.kind === "pressure" && tradeOrders.length > 0 && this.relayTradeShort().length > 0) return false;
    if (state.active?.kind === "pressure") {
      if (owedKits > 0 && kitsPress) {
        setDecision("pressure", pressureWhy);
        return true;
      }
      state.pressureCooldown = this.tick + this.dayTicks() * 60;
      this.finishFollowOn(dry ? PRESSURE_DRY : "Tool kits restocked. The pressure goal closed.");
    }
    if (!state.active && canOpen("pressure")) {
      start("pressure");
      setDecision("pressure", pressureWhy);
      return true;
    }
  }

  // Space: clear land while the kits owed cannot be made from what is in reach. It closes as
  // soon as cleared ground makes them possible, and the pressure goal takes over the gathering.
  goalsSpace(g) {
    const { state, dry, space, clearLand, canOpen, setDecision, start } = g;
    if (state.active?.kind === "space") {
      if (dry && clearLand) {
        setDecision("space", this.spaceWhy(space));
        return true;
      }
      this.finishFollowOn(dry ? PRESSURE_DRY : "Cleared land covers the kits owed. The space goal closed.");
    }
    if (!state.active && canOpen("space")) {
      start("space");
      setDecision("space", this.spaceWhy(space));
      return true;
    }
  }

  // District: stage the waystation kit at the edge, then wait for the operator. The goal is
  // open only while the crew is staging; awaiting, declined and approved are waits, so the
  // pressure goal can still take over whenever kits become makeable again.
  goalsDistrict(g) {
    const { state, food, urgent, blocked, dry, space, district, wantDistrict, districtItem, wantTrade,
      setDecision, start } = g;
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
        return true;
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
        return true;
      }
    }
  }

  // Trade (M5 ticket 3): first the post, then once per caravan visit the orders. The goal stays
  // open until its orders have closed and their shipments are hauled. The orders themselves
  // stand on the book and can be cancelled by the operator at any time.
  goalsTrade(g) {
    const { state, food, urgent, blocked, yieldTarget, yieldWait, market, surplusText, tradePlan, tradeOrders,
      wantPost, pinHeld, setDecision, start } = g;
    if (state.active?.kind === "trade") {
      const goal = state.active;
      if (goal.stage === "post") {
        if (market.post?.status === "commissioned") this.finishFollowOn("Built the trade post. A caravan can camp there now.");
        else if (!market.post) this.finishFollowOn("No edge site was found for a trade post.");
        else {
          setDecision("trade", goal.why ?? "Build the trade post.");
          return true;
        }
      } else if (market.orders.some(order => goal.orders.includes(order.id)) || market.shipments.length > 0) {
        setDecision("trade", goal.why ?? "Trade with the caravan.");
        return true;
      } else this.finishFollowOn(this.tradeOutcome(goal.orders));
    }
    // Since M5 ticket 5 it ranks above a growth target, like camp growth, so goods made to sell
    // are sold: an open ambition goal steps aside for it.
    // M6.5 Relay ticket 10: a kits goal steps aside for the relay's buys too (tool wear kept v8 197's open for weeks, and
    // its transmitter waited on valves past day 120).
    const relayBuys = state.active?.kind === "pressure" && tradeOrders.length > 0 && this.relayTradeShort().length > 0;
    if ((!state.active || state.active.kind === "ambition" || relayBuys) && (wantPost || tradeOrders.length > 0) && !pinHeld("trade")
      && !yieldTarget && !yieldWait && food.margin >= 5 && !blocked && !urgent) {
      const setAside = () => {
        if (state.active) this.finishFollowOn(relayBuys ? "Set aside: the relay's parts come from the caravan first." : "Set aside: there are goods to sell to the caravan first.");
      };
      if (wantPost) {
        const why = `${surplusText} above reserves to sell. A trade post at the map edge lets the caravan buy it.`;
        if (this.requestTradePost(why)) {
          setAside();
          start("trade");
          Object.assign(state.active, { stage: "post", orders: [] });
          setDecision("trade", why);
          return true;
        }
      } else {
        const why = tradeOrders.map(entry => entry.why).join(" ").slice(0, 600);
        setAside();
        start("trade");
        state.tradeVisit = market.caravan.visits;
        Object.assign(state.active, { stage: "orders", orders: this.placeTradeOrders(tradePlan) });
        setDecision("trade", why);
        return true;
      }
    }
  }

  // Camp growth: with nothing wrong and spare hands, build what the camp is short of.
  // It ranks above a growth target, so an open ambition goal steps aside for it.
  // An operator blueprint opens it even through a hold or a rest: the operator asked for it.
  goalsCamp(g) {
    const { state, campPlan, openable, canOpen, setDecision, start } = g;
    if ((!state.active || state.active.kind === "ambition") && (canOpen("camp") || this.campRush(campPlan) && openable("camp", true))) {
      const sponsor = this.workers.find(worker => !worker.job && !worker.nextTile && worker.energy >= 48);
      const id = sponsor ? this.proposeCamp(sponsor, campPlan) : null;
      if (id) {
        if (state.active) this.finishFollowOn("Set aside: the camp has room to grow first.");
        start("camp");
        state.active.site = id;
        if (campPlan.blueprint) state.active.answer = "The operator ordered it.";
        setDecision("camp", campPlan.why);
        return true;
      }
    }
  }

  // Replant: with nothing else to build, plant the tree seeds kept from felled stands. Like camp
  // growth it ranks above a growth target, so an open ambition goal steps aside for it.
  goalsReplant(g) {
    const { state, urgent, blocked, yieldTarget, yieldWait, replantPlan, pin, pinHeld, setDecision, start } = g;
    if ((!state.active || state.active.kind === "ambition") && replantPlan && !yieldTarget && !yieldWait && !blocked && !urgent
      && !pinHeld("replant") && (this.tick >= (state.replantCooldown ?? 0) || pin === "replant")) {
      if (state.active) this.finishFollowOn("Set aside: there are tree seeds to plant first.");
      start("replant");
      setDecision("replant", replantPlan.why);
      return true;
    }
  }

  // Ambition: a measurable growth target when nothing is wrong. It buys real batches, and it
  // is taken once per shortfall. Re-opening it every 120 ticks after it is met turned the
  // colony into a churn of goals with no work, so a met target rests until a later shortage
  // (an empty alloy store) makes another one worth taking.
  // Only open a growth target when it hands the crew something to do. A target that opens
  // with no work behind it closes again within a couple of ticks and only fills the goal
  // history, which is exactly the stall this replaced.
  goalsAmbition(g) {
    const { state, canOpen, setDecision, start } = g;
    if (!state.active && canOpen("ambition")) {
      start("ambition");
      setDecision("ambition", this.ambitionWhy());
      return true;
    }
    if (state.active?.kind === "ambition") {
      setDecision("ambition", this.ambitionWhy());
      return true;
    }
  }

  // Nothing to open: wait, and say why (land short, a district pending, or routine upkeep).
  goalsWait(g) {
    const { dry, wantTrade, setDecision } = g;
    const districtWait = { awaiting: DISTRICT_WAITING, declined: DISTRICT_RESTING, approved: DISTRICT_APPROVED, open: DISTRICT_OPEN_DRY }[this.district?.status];
    setDecision("wait", dry ? (wantTrade ? TRADE_WAITING : districtWait ?? PRESSURE_DRY)
      : "Routine upkeep is sufficient. No sustained shortage or delivery bottleneck justifies a project.");
  }
});
