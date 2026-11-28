"use strict";

// Goals: colony reassessment, goal completion, workshop surveys and wait status.
frontierMixin(FrontierColony, class {
  // reassessColony runs once per check: the facts, the choices shown in the Goals pane, the helpers the
  // goal steps share, then each step in rank order (frontier/goals-steps.js). The first step that
  // settles the decision returns true and ends the check; goalsWait is the fallback.
  reassessColony() {
    const g = this.goalsFacts();
    if (!g) return;
    this.goalsChoices(g);
    this.goalsHelpers(g);
    for (const step of ["goalsFood", "goalsBlocked", "goalsAmbitionDone", "goalsLogistics", "goalsWoodYield",
      "goalsSpirits", "goalsCampActive", "goalsReplantActive", "goalsPressure", "goalsSpace", "goalsDistrict",
      "goalsTrade", "goalsCamp", "goalsReplant", "goalsAmbition", "goalsWait"]) if (this[step](g)) return;
  }

  // The check's gate (has the drive been stored, did anything change) and every fact the goal
  // steps read. Returns null when there is nothing to reassess.
  goalsFacts() {
    const state = this.continuity;
    if (state.startedTick === null && !this.stored("Drive assemblies")) return null;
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
      && (state.blockedSince === null || this.tick !== state.blockedSince + this.urgencyTicks(EXPANSION_WAIT))) return null;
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
    // Stored wood and stone, or deposits to gather them from: a store jammed with goods may hold neither, and the new
    // stockpile's crew gathers its bill straight to the site (chooseExpansionWork).
    const budget = Object.entries(EXTRA_COST).every(([item, count]) =>
      reachablePiles.reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0) >= count) || this.campAffordable(EXTRA_COST);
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
    // Households ticket 12: kits for the spare floor only wait while the camp grows (frontier/households.js).
    const kitsPress = kitsPossible && !this.spareKitsWait(campPlan, state);
    // Trade (M5 ticket 3): sell surplus above reserves, buy what the crew needs new land for.
    const market = this.market;
    const wantTrade = space?.recommended === "trade";
    const surplus = state.startedTick !== null ? this.tradeSurplus() : [];
    const surplusText = surplus.map(entry => this.tradeUnits(entry.count, entry.item)).join(", ");
    const tradeFresh = market.caravan.visits !== (state.tradeVisit ?? 0);
    const tradePlan = state.startedTick !== null && tradeFresh ? this.tradePlan([...dry && space ? space.short : [], ...this.housingShort()]) : null;
    const tradeOrders = tradePlan ? [...tradePlan.sells, ...tradePlan.buys] : [];
    const wantPost = !market.post && surplus.length > 0 && this.campAffordable(TRADE_POST_COST);
    // Trade goods (M5 ticket 5): spare hands make boards and alloy to sell while deposits last.
    const goods = this.updateTradeGoods(state.startedTick !== null && !urgent && !blocked && food.margin >= 5
      && (!state.active || GOODS_GOALS.includes(state.active.kind)));
    const goodsText = Object.keys(goods).filter(item => goods[item]).map(item => item.toLowerCase()).join(" and ");
    // Forestry: tree seeds kept from felled stands, and open ground to plant them in.
    const replantPlan = state.startedTick !== null && food.margin >= 5 ? this.forestryPlan() : null;
    const planting = this.plantingJobs().length;
    return { state, trigger, outputs, piles, slots, carried, hungry, food, urgent, reach, pending, inFlight,
      stranded, waitingCarrier, alternate, reachableOutputs, reachablePiles, pairedPiles, free, jam, blocked,
      sustained, plannedWithdrawal, budget, buildAllowed, camp, manhattan, cuttingWood, shortWood, yieldTarget,
      yieldWait, owedKits, kitsPossible, kitsPress, wantedKits, dry, pressureWhy, space, clearLand, district, wantDistrict,
      districtItem, campBuilding, campPlan, market, wantTrade, surplus, surplusText, tradeFresh, tradePlan,
      tradeOrders, wantPost, goods, goodsText, replantPlan, planting };
  }

  // The choices listed in the Goals pane, in rank order, with the Stakes rows spliced in.
  goalsChoices(g) {
    const { state, food, urgent, waitingCarrier, alternate, reachableOutputs, free, blocked, sustained,
      plannedWithdrawal, budget, buildAllowed, shortWood, yieldTarget, yieldWait, owedKits, kitsPossible, dry,
      pressureWhy, space, clearLand, district, wantDistrict, districtItem, campBuilding, campPlan, market, surplus,
      surplusText, tradeFresh, tradeOrders, wantPost, goodsText, replantPlan, planting } = g;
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
      { action: "Grow the camp", feasible: Boolean(campPlan) && !blocked && !urgent && (this.tick >= (state.campCooldown ?? 0) || this.campRush(campPlan)),
        reason: campBuilding ? `${campBuilding.id} is under way.` : campPlan ? campPlan.why
          : this.tick < (state.campCooldown ?? 0) ? "Letting the last camp building settle."
          // Households tickets 4 and 7: a leaking roof or full housing names what growth waits for (housing.js, rehousing.js).
          : this.rehousingWait() ?? (this.householdsOn() && this.freeBed() < 0 && this.householdShelterWait() === null ? this.housingWait() : "Storage has room, food keeps pace with the crew, and there is not yet enough to spare for a newcomer.") },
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
    Object.assign(g, { choices, spirits });
  }

  // Shared by the goal steps: the evidence kept with a decision, the operator's pin and holds,
  // which goal kinds may open, and how a decision is recorded and a goal started.
  goalsHelpers(g) {
    const { state, trigger, carried, food, urgent, pending, free, blocked, yieldTarget, yieldWait, kitsPress, dry,
      clearLand, campPlan, tradeOrders, wantPost, replantPlan, choices } = g;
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
      ? kitsPress && !yieldWait && food.margin >= 5 && (early || this.tick >= (state.pressureCooldown ?? 0))
      : kind === "space" ? dry && clearLand && food.margin >= 5
        : kind === "camp" ? Boolean(campPlan) && !yieldTarget && !yieldWait && (early || this.tick >= (state.campCooldown ?? 0) || this.campRush(campPlan))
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
    Object.assign(g, { evidence, pin, openable, pinHeld, pinReady, held, canOpen, setDecision, start });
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
      : job.recipe === "fittings" && this.fabrication.batches.fittings + 1 < this.fittingsBatchTarget();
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
