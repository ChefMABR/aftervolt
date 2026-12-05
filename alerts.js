"use strict";

// P1 ticket 2 `hud-alerts`: toasts and the alert feed (display only). Things that need the player
// raise one toast with Locate and an Open link: a crew question, a contract offer, an event
// forecast, a blocked machine, a settler arriving or leaving. The Radio pane keeps the last 30.
// AlertLog only reads the colony (questionCard, contractCard, stakesForecast, moreForecasts,
// fuelLineStages, events) and is never saved, so a watched run saves as an unwatched one. The
// radio log stays as it is. world.js calls refreshAlerts() from refresh().

const ALERT_FEED_MAX = 30;
const ALERT_TOASTS_MAX = 3;
const ALERT_TOAST_MS = 16000;
const ALERT_EVERY = 10;
const ALERT_KINDS = { milestone: "Milestone", question: "Crew question", contract: "Contract", forecast: "Forecast", blocked: "Machine", settler: "Camp", rehousing: "Rehousing", research: "Research" };
// Machine stages that can be located on the map, by fuel line stage id.
const ALERT_STAGE_SITES = { pit: "charcoal", belt: "charcoal", splitter: "generator", generator: "generator", furnace: "furnace" };

function alertLimit(text, size = 150) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > size ? `${flat.slice(0, size - 1)}…` : flat;
}

class AlertLog {
  constructor() { this.reset(null); }

  reset(colony) {
    this.colony = colony;
    this.feed = [];
    this.live = new Map();
    this.seen = new Set();
    this.blocked = new Set();
    this.lastEvent = null;
    this.researchSeen = null;
    this.milestonesSeen = null;
    this.researchPaused = null;
    this.sequence = 0;
  }

  // Read the colony once. Returns { raised, cleared }: alerts that are new, and the keys of
  // sticky alerts whose reason has gone (answered, decided, over).
  scan(colony) {
    if (colony !== this.colony) this.reset(colony);
    const raised = [];
    const raise = (key, kind, text, extra = {}) => {
      if (this.seen.has(key)) return;
      this.seen.add(key);
      const alert = { id: ++this.sequence, key, kind, label: ALERT_KINDS[kind], text: alertLimit(text), tick: colony.tick, link: null, locate: null, ...extra };
      this.feed.unshift(alert);
      this.feed.length = Math.min(ALERT_FEED_MAX, this.feed.length);
      if (extra.isOpen) this.live.set(key, extra.isOpen);
      raised.push(alert);
    };
    this.scanQuestion(colony, raise);
    this.scanContract(colony, raise);
    this.scanForecasts(colony, raise);
    this.scanMachines(colony, raise);
    this.scanCamp(colony, raise);
    this.scanRehousing(colony, raise);
    this.scanResearch(colony, raise);
    this.scanMilestones(colony, raise);
    const cleared = [];
    for (const [key, isOpen] of this.live) {
      if (!isOpen(colony)) { this.live.delete(key); cleared.push(key); }
    }
    return { raised, cleared };
  }

  scanQuestion(colony, raise) {
    const open = colony.questionCard?.()?.open;
    if (!open) return;
    const id = open.id;
    raise(`question:${id}`, "question", `${open.from} asks: ${open.text}`, {
      sticky: true, link: "goals", locate: { worker: open.from },
      isOpen: c => c.questionCard?.()?.open?.id === id,
    });
  }

  scanContract(colony, raise) {
    const card = colony.contractCard?.();
    if (!card || card.status !== "offered") return;
    const id = card.id;
    const post = colony.market?.post;
    raise(`contract:${id}`, "contract", card.text, {
      sticky: true, link: "contract", locate: post?.entrance ? { tile: [...post.entrance] } : { camp: true },
      isOpen: c => { const now = c.contractCard?.(); return now?.id === id && now.status === "offered"; },
    });
  }

  scanForecasts(colony, raise) {
    const cold = colony.stakesForecast?.();
    if (cold?.phase === "forecast") {
      const start = cold.startTick;
      raise(`forecast:cold-night:${start}`, "forecast", cold.why, {
        sticky: true, link: "goals", locate: colony.industry?.charcoal ? { site: "charcoal" } : { camp: true },
        isOpen: c => { const now = c.stakesForecast?.(); return now?.phase === "forecast" && now.startTick === start; },
      });
    }
    for (const event of colony.moreForecasts?.() ?? []) {
      const { kind, startTick } = event;
      raise(`forecast:${kind}:${startTick ?? 0}`, "forecast", event.why, {
        sticky: true, link: "goals", locate: kind === "pit-fire" ? { site: "charcoal" } : kind === "blight" ? { site: "farm" } : { camp: true },
        isOpen: c => c.moreForecasts?.().some(now => now.kind === kind && now.startTick === startTick),
      });
    }
  }

  // A machine on the fuel line that stops because its output is full, raised when it starts
  // and again only after it has cleared.
  scanMachines(colony, raise) {
    const now = new Set();
    for (const stage of colony.fuelLineStages?.() ?? []) {
      if (stage.state !== "blocked") continue;
      now.add(stage.id);
      const key = `blocked:${stage.id}:${this.sequence}`;
      if (this.blocked.has(stage.id)) continue;
      const id = stage.id;
      raise(key, "blocked", `${stage.label} is blocked: ${stage.detail}`, {
        sticky: true, link: "site", locate: { site: ALERT_STAGE_SITES[id] ?? "charcoal" },
        isOpen: c => c.fuelLineStages?.().some(entry => entry.id === id && entry.state === "blocked"),
      });
    }
    this.blocked = now;
  }

  // Settlers arriving and leaving, from the event log. The first scan of a colony (a new game
  // or a loaded save) only notes where the log stands, so old events never flood the stack.
  scanCamp(colony, raise) {
    const events = colony.events ?? [];
    const last = events.reduce((top, event) => Math.max(top, event.id), -1);
    if (this.lastEvent === null) { this.lastEvent = last; return; }
    for (const event of events) {
      if (event.id <= this.lastEvent) continue;
      const shelter = (colony.homeSites?.() ?? colony.shelters ?? []).find(entry => entry.id === event.site);
      const where = shelter?.tile ? { tile: [...shelter.tile] } : { camp: true };
      if (event.type === "settler-arrived") {
        raise(`event:${event.id}`, "settler", colony.householdsOn?.() ? `${event.worker} is walking in to take a free bed.` : `${event.worker} arrived and moved into a shelter.`, { link: "crew", locate: { worker: event.worker } });
      } else if (event.type === "settler-left") {
        raise(`event:${event.id}`, "settler", `${event.worker} packed up and left. The crew is ${colony.workers.length}.`, { link: "radio", locate: where });
      }
    }
    this.lastEvent = last;
  }

  // Households ticket 7: a leaking home, raised once per home and roof wear, kept until it is mended.
  scanRehousing(colony, raise) {
    const card = colony.rehousingCard?.();
    if (card) {
      const { site } = card;
      const since = colony.homeSites().find(entry => entry.id === site);
      raise(`rehousing:${site}:${since ? colony.roofSoundTick(since) : 0}`, "rehousing", card.text, {
        sticky: true, link: "crew", locate: { tile: [...card.tile] },
        isOpen: c => c.rehousingCard?.()?.site === site,
      });
    }
  }

  // M6 Research ticket 5: paused samples, kept until they resume, with Locate on the missing source; a learned tech from
  // the event log (the first scan of a colony only notes where the log stands).
  scanResearch(colony, raise) {
    const card = colony.projectCard?.();
    const tech = card ? colony.labProject().tech : null;
    const pause = card ? `${tech}:${card.item}` : null;
    if (pause && pause !== this.researchPaused) {
      raise(`research:${pause}:${colony.tick}`, "research", card.text, {
        sticky: true, link: "site", locate: { tile: [...card.tile] },
        isOpen: c => c.projectCard?.()?.item === card.item && c.labProject()?.tech === tech,
      });
    }
    this.researchPaused = pause;
    for (const event of colony.events ?? []) {
      if (event.type !== "tech-learned" || this.researchSeen === null || event.id <= this.researchSeen) continue;
      const row = colony.researchTechs?.().find(entry => entry.id === event.tech);
      raise(`event:${event.id}`, "research", `Research done: ${row?.label ?? event.tech}. ${row?.why ?? ""}`, { link: "radio", locate: { site: "lab" } });
    }
    this.researchSeen = (colony.events ?? []).reduce((top, event) => Math.max(top, event.id), -1);
  }

  // M6.5 Relay ticket 1: a toast for each milestone reached while watching (not for those a loaded save already had).
  scanMilestones(colony, raise) {
    const reached = (colony.milestoneList?.() ?? []).filter(row => row.reached);
    if (this.milestonesSeen) {
      for (const row of reached) if (!this.milestonesSeen.has(row.id)) raise(`milestone:${row.id}`, "milestone", `Milestone: ${row.label}.`, { link: "goals", locate: row.site ? { site: row.site } : { home: true } });
    }
    this.milestonesSeen = new Set(reached.map(row => row.id));
  }
}

// Households ticket 7: the Crew pane's "Rehousing" line with Locate, shown while a home's roof leaks.
function refreshRehousingRow(document, colony, locate) {
  const row = document.getElementById("crew-rehousing");
  if (!row) return;
  const card = colony.rehousingCard?.() ?? null;
  row.hidden = !card;
  if (!card) return;
  const text = document.getElementById("crew-rehousing-text");
  if (text && text.textContent !== card.text) text.textContent = card.text;
  const button = document.getElementById("crew-rehousing-locate");
  if (button) button.onclick = () => locate({ tile: [...card.tile] });
}

// ---- the page: toast stack and the feed in the Radio pane ----
let alertDocument = null;
function alertNode(tag, className, text) {
  const node = alertDocument.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function alertWhen(alert, clock) {
  return clock ? clock(alert.tick).label.toLowerCase() : `tick ${alert.tick}`;
}

const ALERT_LINK_LABELS = { goals: "Open Goals", contract: "Open contract", site: "Open site", crew: "Open crew", radio: "Open Radio" };

function startAlerts({ document, now = () => Date.now(), clock = null, locate = () => {}, open = {}, log = new AlertLog() }) {
  alertDocument = document;
  const stack = document.getElementById("alert-stack");
  const feed = document.getElementById("alert-feed");
  if (!stack) return null;
  const toasts = new Map();
  let scanned = -Infinity;

  function actions(alert, toast) {
    const row = alertNode("div", "alert-actions");
    if (alert.locate) {
      const button = alertNode("button", "alert-locate", "Locate");
      button.type = "button";
      button.addEventListener("click", () => locate(alert.locate));
      row.append(button);
    }
    if (alert.link && open[alert.link]) {
      const link = alertNode("button", "alert-link", ALERT_LINK_LABELS[alert.link]);
      link.type = "button";
      link.addEventListener("click", () => open[alert.link]());
      row.append(link);
    }
    if (toast) {
      const close = alertNode("button", "alert-close", "×");
      close.type = "button";
      close.setAttribute("aria-label", "Dismiss alert");
      close.addEventListener("click", () => drop(alert.key));
      row.append(close);
    }
    return row;
  }

  function drop(key) {
    const entry = toasts.get(key);
    if (!entry) return;
    entry.node.remove();
    toasts.delete(key);
  }

  function show(alert) {
    const node = alertNode("div", "alert-toast");
    node.dataset.kind = alert.kind;
    node.setAttribute("role", alert.kind === "question" || alert.kind === "contract" ? "alert" : "status");
    node.append(alertNode("strong", "alert-label", alert.label), alertNode("p", "alert-text", alert.text), actions(alert, true));
    stack.prepend(node);
    toasts.set(alert.key, { node, expires: alert.sticky ? Infinity : now() + ALERT_TOAST_MS });
    // The stack stays short: the oldest toast leaves first (it is still in the feed).
    while (toasts.size > ALERT_TOASTS_MAX) drop(toasts.keys().next().value);
  }

  function drawFeed() {
    if (!feed) return;
    feed.replaceChildren(...log.feed.map(alert => {
      const item = alertNode("li", "alert-item");
      item.dataset.kind = alert.kind;
      const head = alertNode("span", "alert-item-head", `${alert.label} · ${alertWhen(alert, clock)}`);
      item.append(head, alertNode("p", "", alert.text), actions(alert, false));
      return item;
    }));
    const empty = document.getElementById("alert-feed-empty");
    if (empty) empty.hidden = log.feed.length > 0;
  }

  function refresh(colony) {
    refreshRehousingRow(document, colony, locate);
    if (colony.tick - scanned < ALERT_EVERY && colony.tick >= scanned && colony === log.colony) {
      for (const [key, entry] of toasts) if (entry.expires <= now()) drop(key);
      return;
    }
    scanned = colony.tick;
    const before = log.colony;
    const { raised, cleared } = log.scan(colony);
    if (before !== colony) { for (const key of [...toasts.keys()]) drop(key); }
    for (const key of cleared) drop(key);
    for (const alert of raised) show(alert);
    for (const [key, entry] of toasts) if (entry.expires <= now()) drop(key);
    if (raised.length || cleared.length || before !== colony) drawFeed();
    return raised;
  }

  return { log, refresh, toasts, drop };
}

if (typeof module !== "undefined") module.exports = { AlertLog, startAlerts, refreshRehousingRow, ALERT_FEED_MAX, ALERT_TOASTS_MAX, ALERT_KINDS };
