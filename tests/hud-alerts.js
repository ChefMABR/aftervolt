"use strict";

// P1 ticket 2 `hud-alerts`: toasts and the alert feed. A crew question, a contract offer and an
// event forecast each raise one toast with Locate; a blocked machine and a settler arriving or
// leaving do too; the feed keeps 30; a sticky toast leaves when its reason goes; Locate hands the
// page a target that exists; and watching never changes a run (a watched run saves as an unwatched one).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { AlertLog, startAlerts, ALERT_FEED_MAX, ALERT_TOASTS_MAX } = require("../alerts");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

// ---- a tiny fake page ----
function node(tag) {
  const self = {
    tag, children: [], className: "", dataset: {}, attributes: {}, listeners: {}, hidden: false, textContent: "",
    append(...kids) { self.children.push(...kids); kids.forEach(kid => { kid.parent = self; }); },
    prepend(...kids) { self.children.unshift(...kids); kids.forEach(kid => { kid.parent = self; }); },
    replaceChildren(...kids) { self.children = []; self.append(...kids); },
    remove() { if (self.parent) self.parent.children = self.parent.children.filter(kid => kid !== self); },
    setAttribute(name, value) { self.attributes[name] = String(value); },
    addEventListener(type, handler) { self.listeners[type] = handler; },
    click() { self.listeners.click?.(); },
    find(className) { return self.children.filter(kid => kid.className === className).concat(self.children.flatMap(kid => kid.find(className))); },
  };
  return self;
}
function page() {
  const ids = { "alert-stack": node("div"), "alert-feed": node("ul"), "alert-feed-empty": node("p") };
  return { ids, createElement: node, getElementById: id => ids[id] ?? null };
}

const configuration = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, tradeGoods: false, stakes: true, contracts: true };
const build = () => {
  const colony = new Colony(configuration);
  while (colony.tick < 4000) colony.step();
  const post = colony.requestTradePost();
  while (post.status !== "commissioned") { colony.step(); assert.ok(colony.tick < 20000); }
  return colony;
};

const colony = build();
const quiet = build();
const doc = page();
const located = [];
const opened = [];
let clock = 0;
const alerts = startAlerts({ document: doc, now: () => clock, locate: target => located.push(target),
  open: { goals: () => opened.push("goals"), contract: () => opened.push("contract"), site: () => opened.push("site"), crew: () => opened.push("crew"), radio: () => opened.push("radio") } });
const kinds = new Map();
let sticky = 0;
for (let i = 0; i < 160000 && !(kinds.has("question") && kinds.has("contract") && kinds.has("forecast")); i++) {
  colony.step();
  quiet.step();
  for (const alert of alerts.refresh(colony) ?? []) {
    kinds.set(alert.kind, (kinds.get(alert.kind) ?? 0) + 1);
    assert(alert.text.length > 0 && alert.text.length <= 150, "short text");
    assert(alert.locate, `${alert.kind} has a Locate target`);
    assert(alert.link, `${alert.kind} links to its card`);
    if (alert.locate.worker) assert(colony.workers.some(worker => worker.name === alert.locate.worker), "Locate names a real worker");
    if (alert.sticky) sticky++;
  }
  assert(alerts.toasts.size <= ALERT_TOASTS_MAX, "the stack stays short");
  assert.equal(doc.ids["alert-stack"].children.length, alerts.toasts.size, "the page shows the toasts");
}
for (const kind of ["question", "contract", "forecast"]) assert(kinds.get(kind) >= 1, `a ${kind} raised a toast (${[...kinds]})`);
assert(sticky >= 3);
assert.equal(colony.tick, quiet.tick);
assert.equal(colony.exportSave(), quiet.exportSave(), "a watched run saves as an unwatched one");

// Every toast has Locate and an Open link that call the page.
const toast = [...alerts.toasts.values()][0]?.node ?? doc.ids["alert-stack"].children[0];
assert(toast, "a toast is showing");
toast.find("alert-locate")[0].click();
assert.equal(located.length, 1);
toast.find("alert-link")[0].click();
assert.equal(opened.length, 1);
// The feed is the same alerts in the Radio pane, newest first, each with Locate.
assert(doc.ids["alert-feed"].children.length >= 3);
assert.equal(doc.ids["alert-feed-empty"].hidden, true);
assert(doc.ids["alert-feed"].children[0].find("alert-locate").length === 1);
// The dismiss button removes a toast, not the feed entry.
const shown = alerts.toasts.size;
toast.find("alert-close")[0].click();
assert.equal(alerts.toasts.size, shown - 1);

// A sticky alert goes when its reason does: answer the crew's question and its toast leaves.
{
  const log = new AlertLog();
  const run = build();
  let open = null;
  while (!(open = run.questionCard()?.open)) { run.step(); assert(run.tick < 200000, "a question comes"); }
  const first = log.scan(run).raised.filter(alert => alert.kind === "question");
  assert.equal(first.length, 1);
  assert.equal(first[0].locate.worker, open.from);
  assert.equal(log.scan(run).raised.filter(alert => alert.kind === "question").length, 0, "one toast per question");
  // Answered or lapsed, the question closes and its toast goes.
  const answered = [0, 1, 2].some(choice => run.answerQuestion(choice));
  while (!answered && run.questionCard()?.open?.id === open.id) { run.step(); assert(run.tick < 300000, "an unanswered question lapses"); }
  assert(log.scan(run).cleared.includes(first[0].key), "answering clears the toast");
}

// Settlers and blocked machines, read from the event log and the fuel line stages.
{
  const log = new AlertLog();
  const run = build();
  run.note("settler-arrived", { name: "Old Hand" }, { site: "shelter-1" });
  assert.equal(log.scan(run).raised.filter(alert => alert.kind === "settler").length, 0, "events before the first scan never flood the stack");
  run.note("settler-arrived", run.workers[0], { site: "shelter-1" });
  run.note("settler-left", { name: "Wren" }, { site: "shelter-1" });
  const camp = log.scan(run).raised.filter(alert => alert.kind === "settler");
  assert.equal(camp.length, 2);
  assert.match(camp[0].text, new RegExp(run.workers[0].name));
  assert.deepEqual(camp[0].locate, { worker: run.workers[0].name });
  assert(camp[1].locate.tile || camp[1].locate.camp, "a departure locates its shelter or the camp");
  assert.equal(log.scan(run).raised.length, 0, "an event is raised once");
  let blocked = true;
  run.fuelLineStages = () => [{ id: "pit", label: "Charcoal pit", state: blocked ? "blocked" : "running", detail: "6/6 charcoal ready; nothing is pulling it off." }];
  const raised = log.scan(run).raised.filter(alert => alert.kind === "blocked");
  assert.equal(raised.length, 1);
  assert.deepEqual(raised[0].locate, { site: "charcoal" });
  assert.equal(log.scan(run).raised.length, 0, "a blocked machine is raised once");
  blocked = false;
  assert(log.scan(run).cleared.includes(raised[0].key), "an unblocked machine clears its toast");
  blocked = true;
  assert.equal(log.scan(run).raised.filter(alert => alert.kind === "blocked").length, 1, "blocked again raises again");
}

// The feed keeps the last 30, and a new colony starts clean.
{
  const log = new AlertLog();
  const run = build();
  log.scan(run);
  for (let i = 0; i < 45; i++) { run.note("settler-left", { name: `W${i}` }, { site: "shelter-1" }); log.scan(run); }
  assert.equal(log.feed.length, ALERT_FEED_MAX);
  assert.match(log.feed[0].text, /W44/);
  log.scan(build());
  assert.equal(log.feed.length, 0, "a new colony starts with an empty feed");
}

// Non-sticky toasts fade after their time; sticky ones stay until resolved.
{
  const run = build();
  const fakePage = page();
  let time = 0;
  const watch = startAlerts({ document: fakePage, now: () => time });
  watch.refresh(run);
  run.note("settler-left", { name: "Wren" }, { site: "shelter-1" });
  run.tick += 20;
  watch.refresh(run);
  assert.equal(watch.toasts.size, 1);
  time += 60000;
  run.tick += 20;
  watch.refresh(run);
  assert.equal(watch.toasts.size, 0, "a settler toast fades");
  assert.equal(watch.log.feed.length, 1, "the feed keeps it");
}

// Wiring: the page loads alerts.js before world.js, has the stack and feed, and world.js passes Locate and the links.
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const html = read("index.html");
assert(html.includes('id="alert-stack"') && html.includes('id="alert-feed"'));
assert(html.indexOf('src="alerts.js"') > -1 && html.indexOf('src="alerts.js"') < html.indexOf('src="world.js"'));
assert(read("world.js").includes("startAlerts({"));
console.log("hud-alerts passed:", [...kinds].map(([kind, count]) => `${kind} ${count}`).join(", "));
