"use strict";

// Crew pane card (M5.8 Households ticket 8 `traits`). Display only: it reads the colony and paints a canvas; the rules
// never see it. For the selected worker it shows a code-drawn portrait (tunic in their colour, hair and skin from
// their name, a small emblem for their trait), the trait and what it does, and the observer's "why": the last
// choice the trait changed (`colony.traitWhy`), then their skills (`colony.skillsCard`, ticket 9). Hidden with
// households off, when no worker is selected, or for a worker with neither a trait nor skills (`traits: false` and
// `skills: false`).
const CREW_PORTRAIT_SKIN = ["#f1c9a5", "#d9a77c", "#b07a52", "#8a5a3b"];
const CREW_PORTRAIT_HAIR = ["#3d2b22", "#7a5236", "#d6a85a", "#a0412d", "#2a2a2e", "#c9c2b8"];

function crewNameHash(name) {
  let hash = 2166136261;
  for (const char of String(name)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash;
}

// The trait's emblem in a round badge at (x, y), radius r.
function drawTraitEmblem(ctx, trait, x, y, r) {
  ctx.fillStyle = "#111a23";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#e0b45a"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  const s = r * 0.55;
  ctx.fillStyle = "#e0b45a"; ctx.strokeStyle = "#e0b45a"; ctx.lineWidth = 1.4;
  if (trait === "homebody") { // a small house
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - s * 0.7, y, s * 1.4, s * 0.8);
  } else if (trait === "hardy") { // a snowflake
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3;
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.stroke();
    }
  } else if (trait === "tinkerer") { // a gear
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      ctx.fillRect(x + Math.cos(a) * s * 0.85 - 1.2, y + Math.sin(a) * s * 0.85 - 1.2, 2.4, 2.4);
    }
    ctx.beginPath(); ctx.arc(x, y, s * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#111a23"; ctx.beginPath(); ctx.arc(x, y, s * 0.25, 0, Math.PI * 2); ctx.fill();
  } else { // early riser: a sun over the horizon
    ctx.beginPath(); ctx.arc(x, y + s * 0.3, s * 0.55, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - s, y + s * 0.3, s * 2, 1.4);
    for (let k = 1; k < 4; k++) {
      const a = Math.PI + k * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s * 0.75, y + s * 0.3 + Math.sin(a) * s * 0.75);
      ctx.lineTo(x + Math.cos(a) * s * 1.1, y + s * 0.3 + Math.sin(a) * s * 1.1); ctx.stroke();
    }
  }
}

// A head-and-shoulders portrait in a size by size square.
function drawCrewPortrait(ctx, worker, trait, size) {
  const hash = crewNameHash(worker.name);
  const skin = CREW_PORTRAIT_SKIN[hash % CREW_PORTRAIT_SKIN.length];
  const hair = CREW_PORTRAIT_HAIR[(hash >>> 4) % CREW_PORTRAIT_HAIR.length];
  const u = size / 48;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#1b2833"; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#243645"; ctx.fillRect(0, size * 0.62, size, size * 0.38);
  // Shoulders in the worker's colour, a collar line.
  ctx.fillStyle = worker.color ?? "#9fc4f0";
  ctx.beginPath(); ctx.ellipse(24 * u, 50 * u, 19 * u, 14 * u, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(18 * u, 37 * u, 12 * u, 2 * u);
  // Neck and head.
  ctx.fillStyle = skin;
  ctx.fillRect(21 * u, 30 * u, 6 * u, 7 * u);
  ctx.beginPath(); ctx.ellipse(24 * u, 22 * u, 9 * u, 10.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  // Hair: a cap of hair, longer at the back for every other name.
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.ellipse(24 * u, 16.5 * u, 9.6 * u, 6.2 * u, 0, Math.PI, 0); ctx.fill();
  ctx.fillRect(14.4 * u, 15.5 * u, 19.2 * u, 3 * u);
  if (hash & 1) { ctx.fillRect(14.4 * u, 15.5 * u, 3 * u, 12 * u); ctx.fillRect(30.6 * u, 15.5 * u, 3 * u, 12 * u); }
  // Eyes and a small mouth.
  ctx.fillStyle = "#1d1a18";
  ctx.fillRect(20 * u, 22 * u, 2 * u, 2 * u); ctx.fillRect(26 * u, 22 * u, 2 * u, 2 * u);
  ctx.fillStyle = "rgba(80,30,20,0.6)"; ctx.fillRect(22.5 * u, 27.5 * u, 3 * u, 1 * u);
  if (trait) drawTraitEmblem(ctx, trait, 39 * u, 9 * u, 7 * u);
}

// Fill the card for the worker at `index`; `shown` is whether a worker is selected. `onFocus` is the focus row's hook.
function refreshCrewCard(document, colony, index, shown, onFocus) {
  refreshCrewFocus(document, colony, index, shown, onFocus);
  const card = document.getElementById("crew-card");
  if (!card) return;
  const worker = colony.workers[index];
  const why = shown && worker ? colony.traitWhy?.(worker) ?? null : null;
  // Households ticket 9: skills show with traits off too, so the card needs either.
  const skills = shown && worker ? colony.skillsCard?.(worker) ?? null : null;
  card.hidden = !why && !skills;
  if (card.hidden) return;
  const set = (id, text) => {
    const node = document.getElementById(id);
    if (node && node.textContent !== text) node.textContent = text;
  };
  set("crew-trait", why ? why.label : "No trait");
  set("crew-trait-line", why ? why.line : "traits are off in this colony.");
  set("crew-trait-why", !why ? "" : why.last ? `Why: ${why.last.text}` : "Why: the trait has not changed a choice yet.");
  // Households ticket 9: the worker's practised skills, best first, and the last job a less practised worker left them.
  set("crew-skills", skills ? `${skills.text}.${skills.last ? ` ${skills.last.text}` : ""}` : "");
  const canvas = document.getElementById("crew-portrait");
  const trait = why?.trait ?? null;
  const key = `${worker.name}|${worker.color}|${trait}`;
  if (!canvas || canvas.dataset?.portrait === key) return;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return;
  drawCrewPortrait(ctx, worker, trait, canvas.width || 48);
  if (canvas.dataset) canvas.dataset.portrait = key;
}

// Households ticket 11: the focus row under the card. One button per kind of work (`colony.focusCard`); pressing the
// held one clears it. `onFocus(name, family)` is the page's command hook. Hidden with households off or nobody selected.
function refreshCrewFocus(document, colony, index, shown, onFocus) {
  const row = document.getElementById("crew-focus");
  if (!row) return;
  const worker = colony.workers[index];
  const focus = shown && worker ? colony.focusCard?.(worker) ?? null : null;
  row.hidden = !focus;
  if (!focus) return;
  const text = document.getElementById("crew-focus-text");
  if (text && text.textContent !== focus.text) text.textContent = focus.text;
  const options = document.getElementById("crew-focus-options");
  const key = `${worker.name}|${focus.family}`;
  if (!options || options.dataset?.focus === key || !document.createElement) return;
  options.replaceChildren(...focus.options.map(({ id, label }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(focus.family === id));
    button.onclick = () => onFocus?.(worker.name, focus.family === id ? null : id);
    return button;
  }));
  if (options.dataset) options.dataset.focus = key;
}

if (typeof module !== "undefined") module.exports = { refreshCrewCard, refreshCrewFocus, drawCrewPortrait, crewNameHash };
