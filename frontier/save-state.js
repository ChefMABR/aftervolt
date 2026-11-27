"use strict";

// Save loading, part 7: continuity, tree seeds, stakes, blueprints and the final settle.
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// Continuous colony: goals, decisions, questions (schema 7 and up).
function saveContinuity(ctx) {
  const { record, run, save, tick, valid, whole } = ctx;
  if (save.schemaVersion >= 7) {
    const state = save.continuity;
    const clock = value => whole(value) && value <= tick;
    const optionalTick = value => value === null || clock(value);
    const snapshot = value => record(value) && ["carried", "reachableFood", "berries", "pending", "free", "blockedFor"]
      .every(key => whole(value[key])) && Number.isSafeInteger(value.margin) && (value.harvestTick === null || whole(value.harvestTick));
    const choices = value => Array.isArray(value) && value.length >= 4 && value.every(choice =>
      record(choice) && typeof choice.action === "string" && typeof choice.reason === "string" && typeof choice.feasible === "boolean");
    const goal = value => record(value) && whole(value.id) && value.id > 0 && value.id < state.nextId
      && ["food", "logistics", "workshop", "wood-yield", "pressure", "space", "district", "ambition", "camp", "trade", "replant", "spirits"].includes(value.kind) && clock(value.startedTick)
      && (value.kind === "camp" ? typeof value.site === "string" && /^(field|stockpile|shelter|cabin|bunkhouse)-\d+$/.test(value.site) : value.site === undefined)
      // Trade goals (M5 ticket 3): building the post, or the orders placed with one caravan visit.
      && (value.kind === "trade" ? ["post", "orders"].includes(value.stage) && Array.isArray(value.orders)
        && value.orders.length <= MARKET_ITEMS.length * 2 && value.orders.every(id => whole(id) && id > 0 && id < run.market.nextOrder)
        && (value.stage === "orders" || !value.orders.length)
        : value.stage === undefined && value.orders === undefined)
      && (value.targetPile === null || value.kind === "logistics" && run.extraPiles.some(pile =>
        pile.id === value.targetPile && pile.proposedTick >= value.startedTick))
      && (value.kind === "workshop" || whole(value.delivered) && snapshot(value.evidence) && choices(value.choices))
      // Optional since pitch step 4: older saves have neither.
      && (value.why === undefined || typeof value.why === "string" && value.why.length <= 600)
      && (value.basis === undefined || typeof value.basis === "string" && value.basis.length <= 1200
        && GROWTH_GOALS.includes(value.kind))
      // Optional since operator voice ticket 1: the operator's answer, or the crew's own pick (a pin also answers trade and replant goals).
      && (value.answer === undefined || typeof value.answer === "string" && value.answer.length <= 300
        && ANSWER_KINDS.includes(value.kind));
    valid(record(state) && optionalTick(state.startedTick) && optionalTick(state.lastCheck) && optionalTick(state.blockedSince)
      && whole(state.foodCooldown) && state.foodCooldown <= tick + EXPANSION_WAIT
      && whole(state.storageCooldown) && state.storageCooldown <= tick + CONTINUITY_COOLDOWN
      && whole(state.nextId) && state.nextId > 0 && typeof state.threshold === "string"
      && (state.dirty === null || typeof state.dirty === "string")
      && Array.isArray(state.history) && state.history.length <= CONTINUITY_HISTORY
      && (state.growthLevel === undefined || [0, 1, 2].includes(state.growthLevel) && (!state.growthLevel || state.startedTick !== null))
      && (state.pressureCooldown === undefined || whole(state.pressureCooldown))
      && (state.campCooldown === undefined || whole(state.campCooldown))
      && (state.replantCooldown === undefined || whole(state.replantCooldown))
      && (state.spiritsCooldown === undefined || whole(state.spiritsCooldown) && run.stakesOn())
      && (state.tradeVisit === undefined || whole(state.tradeVisit) && state.tradeVisit <= run.market.caravan.visits),
      "continuous colony");
    valid(state.history.every((entry, index) => goal(entry) && clock(entry.finishedTick)
      && entry.finishedTick >= entry.startedTick && entry.id > (state.history[index - 1]?.id ?? 0)
      && typeof entry.outcome === "string")
      && (state.active === null || goal(state.active) && state.active.kind !== "workshop"
        && state.active.id > (state.history.at(-1)?.id ?? 0)), "continuous goal history");
    valid(state.startedTick === null ? state.lastCheck === null && state.decision === null && state.active === null && !state.history.length
      : run.stored("Drive assemblies") > 0 && clock(state.lastCheck) && state.startedTick <= state.lastCheck
        && record(state.decision) && state.decision.tick === state.lastCheck
        && ["food", "clear", "expand", "wait", "wood-yield", "pressure", "space", "district", "ambition", "camp", "trade", "replant", "spirits"].includes(state.decision.chosen)
        && typeof state.decision.trigger === "string" && typeof state.decision.why === "string"
        && snapshot(state.decision.evidence) && choices(state.decision.choices), "continuous goal decision");
    valid(state.questions === undefined || run.validQuestions(state.questions, state, tick), "crew questions");
    // Households ticket 11: focuses, own lamps and when the next request may come (frontier/people.js).
    valid(state.requests === undefined || run.validRequests(state.requests, tick), "crew requests");
    run.continuity = state;
  }
}

// Tree seeds (frontier/forestry.js).
function saveForestry(ctx) {
  const { record, run, save, valid, whole } = ctx;
  // Tree seeds (frontier/forestry.js); older saves have none. Every seed a felled stand left is
  // still kept, going into the ground, or planted.
  const forestry = save.forestry ?? frontierForestry();
  const groves = run.groves();
  const planting = run.workers.filter(worker => worker.job?.stage === "replant");
  valid(record(forestry) && Object.keys(forestry).length === 2 && whole(forestry.seeds) && whole(forestry.dropped)
    && forestry.dropped === forestry.seeds + planting.length + groves.reduce((sum, node) => sum + node.plantings, 0)
    && groves.length <= GROVE_CAP
    && new Set(planting.map(worker => frontierKey(worker.job.tile))).size === planting.length, "tree seeds");
  run.forestry = { seeds: forestry.seeds, dropped: forestry.dropped };
}

// Morale and stakes events (only with stakes on).
function saveStakes(ctx) {
  const { between, record, run, save, tick, valid, whole } = ctx;
  // Stakes ticket 2: one morale record per worker, in crew order, only with stakes on.
  if (run.stakesOn()) {
    // A break is set with the day length when it starts, and the pace can change mid-break, so
    // bound it by the longest day setPace allows (3), not the current one.
    const breakTicks = Math.round(Math.max(SPIRITS_BREAK_DAYS, LEAVE_DAY_OFF) * 151 * 3 * 60);
    // miserableSince and warnedAt (ticket 3) are the clocks of a settler thinking of leaving.
    // Saves from ticket 2 have three fields; the two clocks start empty for them.
    if (Array.isArray(save.morale)) save.morale = save.morale.map(entry => record(entry) && Object.keys(entry).length === 3
      ? { ...entry, miserableSince: null, warnedAt: null } : entry);
    valid(Array.isArray(save.morale) && save.morale.length === run.workers.length && save.morale.every((entry, index) => record(entry)
      && Object.keys(entry).length === 5 && between(entry.score, 0, 100) && whole(entry.stretch) && entry.stretch <= tick
      && (entry.breakUntil === null || whole(entry.breakUntil) && entry.breakUntil <= tick + breakTicks)
      && (entry.miserableSince === null || whole(entry.miserableSince) && entry.miserableSince <= tick)
      && (entry.warnedAt === null || whole(entry.warnedAt) && entry.warnedAt <= tick && entry.miserableSince !== null
        && entry.warnedAt >= entry.miserableSince && run.bedOf(run.workers[index]) >= 0)), "morale");
    run.morale = save.morale.map(({ score, stretch, breakUntil, miserableSince, warnedAt }) => ({ score, stretch, breakUntil, miserableSince, warnedAt }));
    // Ticket 4: the last event day handled, the cold night forecast or under way, and the charcoal the huts have burned (part of the charcoal accounting). Older stakes saves have none.
    const stakes = save.stakes ?? { handled: 0, current: null, burned: 0 };
    const longestDay = 151 * 3 * 60;
    // Ticket 5: the storm, the pit fire and the blight (`more`, made on first use; older stakes saves have none).
    const more = stakes.more;
    const idle = (entry, keys, ok) => record(entry) && Object.keys(entry).length === keys && whole(entry.handled) && (entry.current === null || record(entry.current) && ok(entry.current));
    const moreOk = more === undefined || record(more) && Object.keys(more).length === 3
      && idle(more.storm, 2, current => Object.keys(current).length === 3 && current.day === more.storm.handled && whole(current.start) && whole(current.end)
        && current.end > current.start && current.end - current.start <= longestDay && current.start - tick <= longestDay / 2 && current.end > tick)
      && idle(more.fire, 3, current => Object.keys(current).length === 2 && current.day === more.fire.handled && whole(current.start) && current.start <= tick
        && run.industry.charcoal?.status === "commissioned" && !run.industryOperator("charcoal") && run.industry.charcoal.autoFed !== true)
      && whole(more.fire.lost) && more.fire.lost >= (more.fire.current ? 1 : 0)
      && idle(more.blight, 3, current => Object.keys(current).length === 1 && current.harvest === more.blight.handled
        && ["growing", "ready"].includes(run.farm?.crop) && run.farm.harvests + 1 === current.harvest && run.eventDays("blight", current.harvest).includes(current.harvest))
      && whole(more.blight.lost);
    const putOut = run.workers.filter(worker => worker.job?.stage === "extinguish");
    valid(moreOk && putOut.length <= (more?.fire.current ? 1 : 0)
      && putOut.every(worker => frontierSameTile(worker.job.tile, run.industry.charcoal.entrance)), "stakes events");
    valid(record(stakes) && Object.keys(stakes).length === 3 + Number(more !== undefined) && whole(stakes.handled) && whole(stakes.burned) && (stakes.current === null || record(stakes.current)
      && Object.keys(stakes.current).length === 5 && stakes.current.day === stakes.handled && whole(stakes.current.start) && whole(stakes.current.end)
      && stakes.current.start - tick <= longestDay / 2 && stakes.current.end > stakes.current.start && stakes.current.end - stakes.current.start <= longestDay
      && stakes.current.end > tick - longestDay && whole(stakes.current.need) && stakes.current.need >= 1 && stakes.current.need <= run.workers.length + 8
      && (stakes.current.warm === null ? tick < stakes.current.start : typeof stakes.current.warm === "boolean" && tick >= stakes.current.start)), "stakes events");
    run.stakes = stakes.current === null ? { handled: stakes.handled, current: null, burned: stakes.burned }
      : { handled: stakes.handled, current: { day: stakes.current.day, start: stakes.current.start, end: stakes.current.end, need: stakes.current.need, warm: stakes.current.warm }, burned: stakes.burned };
    if (more !== undefined) run.stakes.more = {
      storm: { handled: more.storm.handled, current: more.storm.current && { day: more.storm.current.day, start: more.storm.current.start, end: more.storm.current.end } },
      fire: { handled: more.fire.handled, current: more.fire.current && { day: more.fire.current.day, start: more.fire.current.start }, lost: more.fire.lost },
      blight: { handled: more.blight.handled, current: more.blight.current && { harvest: more.blight.current.harvest }, lost: more.blight.lost } };
  } else valid(save.morale === undefined && save.stakes === undefined, "morale");
}

// Settle the loaded fields on the colony, then operator blueprints.
function saveFinish(ctx) {
  const { berryMeals, cropMeals, events, harvested, messages, rationMeals, run, save, sequence, storage, surveys,
    tick, valid } = ctx;
  Object.assign(run, { tick, storage, messages, events, sequence, harvested, rationMeals, berryMeals, cropMeals, surveys });
  if (save.departedMeals) run.departedMeals = save.departedMeals;
  run.stewMeals = save.stewMeals ?? 0;
  // P1 ticket 3: operator blueprints. Older saves have none.
  if (save.blueprints !== undefined) {
    valid(run.validBlueprints(save.blueprints, tick), "blueprints");
    run.blueprintNext = save.blueprints.next;
    run.blueprints = save.blueprints.list.map(entry => ({ ...entry, tile: [...entry.tile] }));
  }
  // P1 ticket 4: held crew proposals. Older saves have none.
  if (save.buildVetoes !== undefined) {
    valid(run.validVetoes(save.buildVetoes, tick), "build vetoes");
    run.buildVetoes = { ...save.buildVetoes };
  }
}
