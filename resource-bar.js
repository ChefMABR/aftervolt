"use strict";

// P1 ticket 1 `hud-resource-bar`: the resource bar above the map (display only). One chip per
// item the colony has seen, grouped Food, Raw, Made, then credits, crew and power. A chip shows
// the item's drawn icon, its count and a trend arrow, turns amber or red from the resource
// ledger's state, pulses when the count moves, and opens a hover card with the detail. It reads
// colony.resourceLedger(), colony.foodLedger() and the observer-side ResourceRateLedger and
// FoodLedger (world.js feeds the food window every tick) and changes nothing.
// world.js calls refreshResourceBar() from refresh() and passes the click handlers in `open`.

const RESOURCE_BAR_EVERY = 15;
const RESOURCE_TREND_MARK = { up: "▲", down: "▼", flat: "" };
const RESOURCE_BAR_GROUPS = [["food", "Food"], ["raw", "Raw"], ["made", "Made"]];
// Steward `clean-screen`: with Stats off only these chips show (and any item running short); ledger.css hides the rest.
const RESOURCE_CORE = Object.freeze(["runway", "Wood", "Stone"]);
const resourceBar = { root: null, chips: new Map(), groups: new Map(), card: null, tick: -Infinity, colony: null, shown: null };

function resourceNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function resourceChip(key, label, iconHtml) {
  const chip = resourceNode("button", "res-chip");
  chip.type = "button";
  const icon = resourceNode("span", "res-icon");
  if (iconHtml) icon.innerHTML = iconHtml;
  const count = resourceNode("strong", "res-count");
  const trend = resourceNode("i", "res-trend");
  chip.append(icon, resourceNode("span", "res-name", label), count, trend);
  chip.hidden = true;
  chip.dataset.state = "ok";
  chip.addEventListener("mouseenter", () => showResourceCard(key, chip));
  chip.addEventListener("focus", () => showResourceCard(key, chip));
  chip.addEventListener("mouseleave", hideResourceCard);
  chip.addEventListener("blur", hideResourceCard);
  chip.addEventListener("animationend", () => { chip.dataset.pulse = ""; });
  return { key, chip, count, trend, value: null, lines: [] };
}

function buildResourceBar(colony) {
  const root = document.getElementById("resource-bar");
  resourceBar.root = root;
  resourceBar.chips.clear();
  resourceBar.groups.clear();
  const children = [];
  for (const [id, label] of RESOURCE_BAR_GROUPS) {
    const group = resourceNode("div", "res-group");
    group.hidden = true;
    group.dataset.group = id;
    const items = RESOURCE_GROUPS.find(entry => entry.id === id).items;
    const entries = [];
    if (id === "food") entries.push(resourceChip("runway", "Runway", itemIconHtml("Rations", 22)));
    for (const item of items) entries.push(resourceChip(item, item, itemIconHtml(item, 22)));
    group.append(resourceNode("span", "res-label", label), ...entries.map(entry => entry.chip));
    for (const entry of entries) {
      resourceBar.chips.set(entry.key, entry);
      if (RESOURCE_CORE.includes(entry.key)) entry.chip.dataset.core = "true";
    }
    resourceBar.groups.set(id, { group, keys: entries.map(entry => entry.key) });
    children.push(group);
  }
  const status = resourceNode("div", "res-group res-status");
  const extras = ["credits", "crew", "power"].map(key => resourceChip(key, { credits: "Credits", crew: "Crew", power: "Power" }[key], ""));
  status.append(...extras.map(entry => entry.chip));
  for (const entry of extras) resourceBar.chips.set(entry.key, entry);
  children.push(status);
  const card = document.getElementById("resource-card");
  resourceBar.card = card;
  root.replaceChildren(...children);
  resourceBar.colony = colony;
}

function showResourceCard(key, chip) {
  const entry = resourceBar.chips.get(key);
  const card = resourceBar.card;
  if (!entry || !card || !entry.lines.length) return;
  card.replaceChildren(...entry.lines.map((line, index) => resourceNode(index ? "p" : "h3", "", line)));
  card.hidden = false;
  card.dataset.key = key;
  const box = chip.getBoundingClientRect();
  const width = card.offsetWidth || 260;
  const left = Math.max(8, Math.min(box.left, (typeof window === "undefined" ? 1200 : window.innerWidth) - width - 8));
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(box.bottom + 6)}px`;
}

function hideResourceCard() {
  if (resourceBar.card) resourceBar.card.hidden = true;
}

function setResourceChip(entry, { value, text, state, trend, lines, label }) {
  const { chip } = entry;
  chip.hidden = false;
  chip.dataset.state = state;
  if (entry.count.textContent !== text) entry.count.textContent = text;
  const mark = RESOURCE_TREND_MARK[trend?.direction ?? "flat"];
  if (entry.trend.textContent !== mark) entry.trend.textContent = mark;
  entry.trend.dataset.direction = trend?.direction ?? "flat";
  // A count that moved pulses: green for more, amber for less. Animation is plain CSS and
  // switches off under prefers-reduced-motion.
  if (entry.value !== null && value !== entry.value) chip.dataset.pulse = value > entry.value ? "up" : "down";
  entry.value = value;
  entry.lines = lines;
  chip.setAttribute("aria-label", label ?? `${lines[0]}. ${lines[1] ?? ""}`);
  if (!resourceBar.card?.hidden && resourceBar.card?.dataset.key === entry.key) showResourceCard(entry.key, chip);
}

const resourceDays = days => !Number.isFinite(days) ? "no meals due" : days >= 10 ? "10+ days" : `${days.toFixed(1)} days`;
const resourcePlural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

// One day's food as words: "made 6, eaten 9", or by item for the runway card.
const resourceFoodDay = (bucket, item) => item === "Rations" ? `eaten ${bucket.eaten.Rations} (rations are never made)`
  : `made ${bucket.made[item]}, eaten ${bucket.eaten[item]}`;
const resourceFoodSum = (bucket, side) => FOOD_LEDGER_ITEMS.reduce((sum, item) => sum + bucket[side][item], 0);
const resourceFoodSplit = bucket => FOOD_LEDGER_ITEMS.map(item => `${item.toLowerCase()} ${item === "Rations" ? "" : `${bucket.made[item]}/`}${bucket.eaten[item]}`).join(", ");

// The food lines of a food chip's card: made vs eaten today and over the last whole day.
function resourceFoodItemLines(item, report) {
  if (!report) return [];
  const lines = [`Today so far: ${resourceFoodDay(report.today, item)}`];
  if (report.yesterday) lines.push(`Yesterday: ${resourceFoodDay(report.yesterday, item)}`);
  return lines;
}

// The runway card: the forecast, the pantry counted with pockets, and made vs eaten per day.
function resourceRunwayLines(food, ledger, report) {
  const lines = ["Food runway", `${food.supply} meals of food, ${food.demand} needed in the next 150 sim s.`,
    Number.isFinite(food.days) ? `Lasts about ${resourceDays(food.days)} at the current pace.` : "Nobody needs a meal soon."];
  if (ledger) {
    lines.push(`Pantry ${ledger.total} meals, ${ledger.carried} of them carried by the crew. About ${resourceDays(ledger.daysLeft)} at ${ledger.perDay.toFixed(1)} meals a day (${ledger.measured ? "eaten yesterday" : "forecast"}).`);
  }
  if (report) {
    const day = report.yesterday ?? report.today;
    const when = report.yesterday ? "Yesterday" : "Today so far";
    lines.push(`${when}: made ${resourceFoodSum(day, "made")}, eaten ${resourceFoodSum(day, "eaten")} (made/eaten: ${resourceFoodSplit(day)}).`);
  }
  lines.push("Click to open the farm.");
  return lines;
}

function resourceItemLines(row, trend, colony, pileLabelOf, foodReport = null) {
  const lines = [`${row.item} · ${row.total} on hand`];
  const where = row.where.map(entry => `${pileLabelOf(entry.id)} ${entry.count}`).join(", ");
  const parts = [row.stored ? `${row.stored} stored${where && row.where.length > 1 ? ` (${where})` : ""}` : "",
    row.carried ? `${row.carried} carried by the crew` : "", row.buffered ? `${row.buffered} in machines and sites` : ""].filter(Boolean);
  lines.push(parts.length ? parts.join(" · ") : "None held right now.");
  if (row.reserved || row.incoming) lines.push(`${row.reserved} reserved for jobs · ${row.incoming} on the way in`);
  if (trend.ticks) {
    const per = trend.perDay;
    lines.push(`${per > 0 ? "+" : ""}${per} a day (net, over the last ${Math.max(1, Math.round(trend.ticks / (colony.dayTicks() * 60) * 24))} sim hours)`);
  }
  if (row.group === "food") lines.push(...resourceFoodItemLines(row.item, foodReport));
  if (row.state !== "ok") lines.push(`${row.stateLabel[0].toUpperCase()}${row.stateLabel.slice(1)}${row.detail ? `: ${row.detail}` : "."}`);
  lines.push("Click to open the Inventory.");
  return lines;
}

// Observer-only stock window behind the trend arrows. Never saved; restarts on load.
const resourceRates = new ResourceRateLedger();
// Observer-only food day window (made and eaten per day). world.js observes it every tick.
const foodLedger = new FoodLedger();
// Click targets live in world.js (global functions, called lazily).
const resourceOpen = {
  inventory: () => showInventory(),
  food: () => inspectFrontierSite("farm", true),
  market: () => { showInspector("site"); byId("frontier-market").scrollIntoView?.({ block: "nearest" }); },
  crew: () => showInspector("crew"),
  power: () => inspectFrontierSite("generator", true),
};

function refreshResourceBar(colony, rates = resourceRates, open = resourceOpen, pileLabelOf = pileLabel, foodWindow = foodLedger) {
  if (!resourceBar.root) buildResourceBar(colony);
  rates.observe(colony);
  if (colony === resourceBar.colony && colony.tick - resourceBar.tick < RESOURCE_BAR_EVERY && colony.tick >= resourceBar.tick) return;
  if (colony !== resourceBar.colony) {
    for (const entry of resourceBar.chips.values()) { entry.value = null; entry.chip.hidden = true; }
    resourceBar.colony = colony;
  }
  resourceBar.tick = colony.tick;
  const view = colony.resourceLedger();
  const foodReport = foodWindow ? foodWindow.report(colony) : null;
  for (const row of view.rows) {
    const entry = resourceBar.chips.get(row.item);
    const seen = rates.has(row.item) || row.total > 0;
    if (!seen) { entry.chip.hidden = true; continue; }
    const trend = rates.trend(colony, row.item, row.total);
    setResourceChip(entry, { value: row.total, text: String(row.total), state: row.state, trend,
      lines: resourceItemLines(row, trend, colony, pileLabelOf, foodReport) });
    entry.chip.onclick = () => open.inventory(row.item);
  }
  const food = view.food;
  const runway = resourceBar.chips.get("runway");
  const foodSeen = ["Crops", "Berries", "Rations"].some(item => !resourceBar.chips.get(item).chip.hidden);
  if (foodSeen) {
    setResourceChip(runway, { value: Math.floor(food.days * 10), text: resourceDays(food.days), state: food.state, trend: null,
      lines: resourceRunwayLines(food, colony.foodLedger(foodWindow ? foodWindow.eatenPerDay(colony) : null), foodReport) });
    runway.chip.onclick = () => open.food();
  } else runway.chip.hidden = true;
  for (const [id, { group, keys }] of resourceBar.groups) {
    group.hidden = !keys.some(key => !resourceBar.chips.get(key).chip.hidden);
  }
  const market = colony.market;
  const credits = resourceBar.chips.get("credits");
  if (market.treasury > 0 || market.earned > 0) {
    setResourceChip(credits, { value: market.treasury, text: String(market.treasury), state: "ok", trend: null,
      lines: ["Credits", `${market.treasury} in the treasury, ${market.escrow} held for open buy orders.`, `${market.earned} earned and ${market.spent} spent in all.`, "Click to open the market."] });
    credits.chip.onclick = () => open.market();
  } else credits.chip.hidden = true;
  const moods = colony.moraleLedger();
  const worst = moods.find(entry => entry.state === "miserable") ?? moods.find(entry => entry.state === "low");
  const crew = resourceBar.chips.get("crew");
  setResourceChip(crew, { value: moods.length, text: `${moods.length} · ${(worst?.stateLabel ?? "Content").toLowerCase()}`,
    state: worst?.state === "miserable" ? "dry" : worst ? "short" : "ok", trend: null,
    lines: ["Crew", `${resourcePlural(moods.length, "worker")}. ${worst ? `${worst.name} is ${worst.stateLabel.toLowerCase()}: ${worst.reasons.map(reason => reason.text).join(", ")}.` : "Everyone is content."}`, "Click to open the crew."] });
  crew.chip.onclick = () => open.crew();
  const power = resourceBar.chips.get("power");
  if (colony.power.generator) {
    const state = colony.previewPower();
    setResourceChip(power, { value: state.supplyW, text: `${state.supplyW}/${state.demandW} W`,
      state: state.connection === "fuel-starved" ? "dry" : state.connection === "underpowered" ? "short" : "ok", trend: null,
      lines: ["Power", `${state.supplyW} W supplied, ${state.demandW} W needed. ${state.fuel} charcoal in the generator.`,
        state.connection === "underpowered" ? `Work runs at ${state.throttle}%.` : `Generator ${state.connection}.`, "Click to open the generator."] });
    power.chip.onclick = () => open.power();
  } else power.chip.hidden = true;
}
