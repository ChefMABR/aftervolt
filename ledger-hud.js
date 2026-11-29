"use strict";

// Frontier Ledger HUD (chef's pick 2026-11-29, DECISIONS): the map fills the screen and the HUD floats over it
// in walnut-and-brass panels (ledger.css). This file is display only. It draws the crew portrait bar, the day
// dial beside the clock and the icons on the bottom menu bar, and it opens and closes the inspector dock: the
// menu bar's buttons are the dock tabs, pressing the open tab again closes the dock, and the Build tab also
// shows the Build menu tray above the bar. world.js calls refreshLedgerHud() from refresh() and
// ledgerDock.show() from showInspector(); both are guarded, so the node test harness runs without this file.

const LEDGER_MENU_ICONS = {
  crew: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.6-7.5 8-7.5s8 2.5 8 7.5z"/>',
  site: '<path d="M12 22s-7-6.6-7-12a7 7 0 0114 0c0 5.4-7 12-7 12z"/><circle cx="12" cy="10" r="2.6" fill="var(--ledger-icon-hole)"/>',
  goals: '<path d="M6 3v19" stroke-width="2" fill="none" stroke="currentColor"/><path d="M7 4h12l-3 4.5 3 4.5H7z"/>',
  build: '<path d="M4 20l9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M11 5l6-2 4 4-2 6-4-4z"/>',
  research: '<path d="M9 3h6M10 3v6l-6 10c-.7 1.3.2 2 1.3 2h13.4c1.1 0 2-.7 1.3-2L14 9V3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.5 16h11l2 3.4c.4.8-.1 1.6-1 1.6H5.5c-.9 0-1.4-.8-1-1.6z"/>',
  radio: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M7 9l11-6" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="15" r="2.6" fill="var(--ledger-icon-hole)"/>',
};
const LEDGER_MENU_LABELS = { crew: "Crew", site: "Sites", goals: "Goals", build: "Build", research: "Research", radio: "Radio" };

const ledgerHud = { crewKey: "", portraits: [], dialHour: -1 };

function ledgerBody() {
  return typeof document !== "undefined" ? document.body : null;
}

// The dock is open when the body carries `dock-open`; `tray-open` shows the Build menu while the Build tab is open.
const ledgerDock = {
  view: "crew",
  colony: null,
  // Open means the dock or the research notebook is showing.
  isOpen() { const body = ledgerBody(); return Boolean(body?.classList.contains("dock-open") || body?.classList.contains("notebook-open")); },
  sync() {
    const body = ledgerBody();
    if (!body) return;
    const dock = body.classList.contains("dock-open");
    const tray = dock && this.view === "build";
    body.classList.toggle("tray-open", tray);
    // A hidden tray must not keep a picked building: it would go on eating map clicks with no Done button in sight.
    if (!tray && typeof buildPutAway === "function") buildPutAway();
    const notebookOn = body.classList.contains("notebook-open");
    for (const view of Object.keys(LEDGER_MENU_LABELS)) {
      const open = view === "research" ? notebookOn : dock && this.view === view;
      document.getElementById(`dock-${view}`)?.setAttribute("data-open", String(open));
    }
  },
  open() { ledgerBody()?.classList.add("dock-open"); this.sync(); },
  close() {
    ledgerBody()?.classList.remove("dock-open");
    if (typeof closeResearchNotebook === "function") closeResearchNotebook();
    this.sync();
  },
  // From showInspector(view, focus): a focused view opens the dock; an unfocused one (load, reset) only follows it.
  show(view, focus) {
    this.view = view;
    // Research opens the notebook over the map instead of the dock.
    if (view === "research" && typeof openResearchNotebook === "function") {
      if (focus) { ledgerBody()?.classList.remove("dock-open"); openResearchNotebook(this.colony); }
      this.sync();
      return;
    }
    if (typeof closeResearchNotebook === "function") closeResearchNotebook();
    if (focus) this.open();
    else this.sync();
  },
};

// A top-level const is not a property of globalThis; world.js reaches the dock through globalThis.
globalThis.ledgerDock = ledgerDock;

function ledgerSvg(paths, size = 24) {
  return `<svg class="ledger-icon" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="currentColor">${paths}</svg>`;
}

function startLedgerHud() {
  if (typeof document === "undefined" || !document.body) return;
  for (const [view, label] of Object.entries(LEDGER_MENU_LABELS)) {
    const button = document.getElementById(`dock-${view}`);
    if (!button || button.dataset.ledger) continue;
    button.dataset.ledger = "1";
    button.innerHTML = `${ledgerSvg(LEDGER_MENU_ICONS[view])}<span>${label}</span>`;
  }
  const close = document.getElementById("dock-close");
  if (close) close.onclick = () => ledgerDock.close();
  ledgerDock.sync();
}

// The day dial: a disc split into day (gold) and night (blue), dawn at 06:00 and dusk at 18:00, with a hand.
function ledgerDial(hour) {
  const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
  const x = (18 + Math.cos(angle) * 13).toFixed(1);
  const y = (18 + Math.sin(angle) * 13).toFixed(1);
  return '<svg viewBox="0 0 36 36" width="40" height="40" aria-hidden="true">'
    + '<circle cx="18" cy="18" r="16.5" fill="#1d140d" stroke="#c9a15a" stroke-width="1.5"/>'
    + '<path d="M18 18L18 3.5A14.5 14.5 0 0 1 32.5 18z" fill="#f4c96a"/>'
    + '<path d="M18 18L32.5 18A14.5 14.5 0 0 1 18 32.5z" fill="#e88a3a" opacity=".75"/>'
    + '<path d="M18 18L18 32.5A14.5 14.5 0 0 1 3.5 18A14.5 14.5 0 0 1 18 3.5z" fill="#22304a"/>'
    + `<path d="M18 18L${x} ${y}" stroke="#f3e7cc" stroke-width="2" stroke-linecap="round"/>`
    + '<circle cx="18" cy="18" r="2" fill="#c9a15a"/></svg>';
}

function buildCrewBar(bar, colony, select) {
  ledgerHud.portraits = colony.workers.map((worker, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "crew-face";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 88;
    canvas.setAttribute("aria-hidden", "true");
    const trait = colony.traitWhy?.(worker)?.trait ?? null;
    const ctx = canvas.getContext?.("2d");
    if (ctx && typeof drawCrewPortrait === "function") drawCrewPortrait(ctx, worker, trait, 88);
    const name = document.createElement("b");
    name.textContent = worker.name;
    const meter = document.createElement("i");
    meter.className = "crew-meter";
    const fill = document.createElement("span");
    meter.append(fill);
    button.append(canvas, name, meter);
    button.onclick = () => select(index);
    return { button, fill };
  });
  bar.replaceChildren(...ledgerHud.portraits.map(entry => entry.button));
}

// view: { selected, crewSelected, hour, select(index) }.
function refreshLedgerHud(colony, view) {
  if (typeof document === "undefined") return;
  ledgerDock.colony = colony;
  if (typeof refreshResearchNotebook === "function") refreshResearchNotebook(colony);
  const bar = document.getElementById("crew-bar");
  if (bar) {
    const key = colony.workers.map(worker => `${worker.name}|${worker.color}`).join(",");
    if (key !== ledgerHud.crewKey) {
      ledgerHud.crewKey = key;
      buildCrewBar(bar, colony, view.select);
    }
    colony.workers.forEach((worker, index) => {
      const entry = ledgerHud.portraits[index];
      if (!entry) return;
      const energy = Math.max(0, Math.min(100, Math.round(worker.energy)));
      entry.fill.style.width = `${energy}%`;
      entry.button.dataset.tired = String(energy < 35);
      entry.button.setAttribute("aria-pressed", String(view.crewSelected && index === view.selected));
      entry.button.title = `${worker.name} · ${energy}% energy`;
    });
  }
  const dial = document.getElementById("ledger-dial");
  if (dial && view.hour !== ledgerHud.dialHour) {
    ledgerHud.dialHour = view.hour;
    dial.innerHTML = ledgerDial(view.hour);
  }
}

if (typeof document !== "undefined" && document.body) startLedgerHud();
