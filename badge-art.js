"use strict";

// Look 2 C3 `art-badges`: machine-state badges that tell the state without covering the art.
// Display only: it reads `machineStates()` (frontier-art.js) and draws into `pen`; the rules
// never see it. Badges are drawn on #map in both renderers (drawPowerOverlay), before the night,
// so they dim with it: Canvas covers them with its night layer, Pixi with drawOverlayNight.
//
// - A badge sits on the building's east roof corner, at eave height, not on the roof peak, so the
//   chimney, vent and smoke stay in view.
// - It keeps about the same size on screen at every zoom: BADGE_SCREEN_RADIUS pixels, never more
//   than BADGE_MAX_RADIUS map units (so it never grows past the old badge when zoomed out) and
//   never less than BADGE_MIN_RADIUS (so it still reads when zoomed in).
// - Neighbouring machines in the same state with no batch in hand (three kilns all waiting)
//   merge into one badge with a count chip; the others keep a small pip in the state colour, so
//   each one still says which it is. A batch's progress ring is never merged away.
// - Far view (zoomed out past FAR_ZOOM) shows one small coloured dot per machine instead: dots are
//   small enough not to crowd, and merging there would hide where the stalled machines are.
const BADGE_SCREEN_RADIUS = 6.5;
const BADGE_MIN_RADIUS = 3.5;
const BADGE_MAX_RADIUS = 7;
const BADGE_DOT_RADIUS = 2.2; // screen pixels, far view
const BADGE_MERGE_TILES = 3.2; // centre to centre, chained through the group
const BADGE_EAVE = 0.6; // share of the building's height the corner badge sits at
const BADGE_CORNER = 0.25; // how far in from the east corner, as a share of the footprint
const BADGE_PIP = 0.42; // a merged member's pip, as a share of the badge radius

// Where a machine's badge goes: the east roof corner, inside the walls (they stand in from the
// footprint) and below the peak, so it sits on the roof edge rather than over the chimney.
function badgeAnchor(box, height) {
  return iso(box.x + box.w * (1 - BADGE_CORNER), box.y + box.d * BADGE_CORNER, height * BADGE_EAVE);
}

// Badge radius in map units for a camera zoom.
function badgeRadius(zoom) {
  return Math.max(BADGE_MIN_RADIUS, Math.min(BADGE_MAX_RADIUS, BADGE_SCREEN_RADIUS / zoom));
}

// The badges to draw for a list of machine states: { x, y, state, progress, count, keys }.
// Pure: tests call it with plain entries ({ key, state, progress, centre: [tx, ty], at: [x, y] }).
function machineBadges(entries, far = false) {
  const mergeable = entry => !far && entry.progress === null;
  const groups = [];
  const placed = new Set();
  for (const entry of entries) {
    if (placed.has(entry)) continue;
    placed.add(entry);
    const group = [entry];
    if (mergeable(entry)) {
      // Chain through the group: a row of five kilns merges even if the ends are far apart.
      for (let i = 0; i < group.length; i++) {
        for (const other of entries) {
          if (placed.has(other) || other.state !== entry.state || !mergeable(other)) continue;
          if (Math.hypot(other.centre[0] - group[i].centre[0], other.centre[1] - group[i].centre[1]) > BADGE_MERGE_TILES) continue;
          placed.add(other);
          group.push(other);
        }
      }
    }
    // The group's badge sits on the member nearest the group's middle, so it is always on a roof.
    const mx = group.reduce((sum, item) => sum + item.at[0], 0) / group.length;
    const my = group.reduce((sum, item) => sum + item.at[1], 0) / group.length;
    const host = group.reduce((best, item) => Math.hypot(item.at[0] - mx, item.at[1] - my) < Math.hypot(best.at[0] - mx, best.at[1] - my) ? item : best);
    groups.push({ x: host.at[0], y: host.at[1], state: entry.state, progress: group.length === 1 ? entry.progress : null,
      count: group.length, keys: group.map(item => item.key), pips: group.filter(item => item !== host).map(item => item.at) });
  }
  return groups;
}

// Every machine's badge entry, read from machineStates().
function machineBadgeEntries() {
  return machineStates().map(({ key, site, width, depth, height, state, progress }) => {
    const box = structureFrame(site, width, depth).box;
    return { key, state, progress, centre: [box.x + box.w / 2, box.y + box.d / 2], at: badgeAnchor(box, height) };
  });
}

function drawMachineBadges() {
  const far = farView();
  for (const badge of machineBadges(machineBadgeEntries(), far)) {
    if (far) drawMachineDot(badge.x, badge.y, badge.state, BADGE_DOT_RADIUS / camera.zoom);
    else {
      const radius = badgeRadius(camera.zoom);
      for (const [x, y] of badge.pips) drawMachineDot(x, y, badge.state, radius * BADGE_PIP);
      drawMachineBadge(badge.x, badge.y, badge.state, badge.progress, radius, badge.count);
    }
  }
}

function badgeColor(state) {
  return state === "none" ? "#e3e8e7" : MACHINE_STATE_COLORS[state];
}

// Far view: a coloured dot with a dark rim; no power is a light ring with a dark middle.
function drawMachineDot(x, y, state, radius) {
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fillStyle = state === "none" ? "#101820" : badgeColor(state);
  pen.fill();
  pen.lineWidth = radius * 0.45;
  pen.strokeStyle = state === "none" ? badgeColor(state) : "#101820";
  pen.stroke();
  pen.lineWidth = 1;
}

// A state badge: a dark disc, a ring that fills as the batch in hand progresses, and a glyph that
// says the state without colour (play, pause, hourglass, cross, no power). Drawn at radius 8 in
// its own units and scaled to `radius`. A merged badge carries a count chip on its right.
function drawMachineBadge(x, y, state, progress, radius = 8, count = 1) {
  const color = badgeColor(state);
  pen.save();
  pen.translate(x, y);
  pen.scale(radius / 8, radius / 8);
  pen.beginPath();
  pen.arc(0, 0, 8, 0, Math.PI * 2);
  pen.fillStyle = "#101820";
  pen.fill();
  pen.lineWidth = 2;
  pen.strokeStyle = "#3a4650";
  pen.stroke();
  pen.beginPath();
  if (progress !== null) pen.arc(0, 0, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.04, progress));
  else pen.arc(0, 0, 8, 0, Math.PI * 2);
  pen.strokeStyle = color;
  pen.stroke();
  pen.lineWidth = 1;
  pen.fillStyle = color;
  pen.strokeStyle = color;
  pen.beginPath();
  if (state === "running") {
    pen.moveTo(-2.5, -3.5);
    pen.lineTo(3.5, 0);
    pen.lineTo(-2.5, 3.5);
    pen.closePath();
    pen.fill();
  } else if (state === "idle") {
    pen.rect(-3, -3.5, 2, 7);
    pen.rect(1, -3.5, 2, 7);
    pen.fill();
  } else if (state === "waiting") {
    pen.moveTo(-3, -3.5);
    pen.lineTo(3, -3.5);
    pen.lineTo(-3, 3.5);
    pen.lineTo(3, 3.5);
    pen.closePath();
    pen.fill();
  } else if (state === "blocked") {
    pen.lineWidth = 2;
    pen.moveTo(-3, -3);
    pen.lineTo(3, 3);
    pen.moveTo(3, -3);
    pen.lineTo(-3, 3);
    pen.stroke();
    pen.lineWidth = 1;
  } else {
    // No power: a bolt struck through.
    pen.moveTo(1.5, -4);
    pen.lineTo(-2, 0.5);
    pen.lineTo(0, 0.5);
    pen.lineTo(-1.5, 4);
    pen.lineTo(2, -0.5);
    pen.lineTo(0, -0.5);
    pen.closePath();
    pen.fill();
  }
  if (count > 1) {
    // Count chip: a small dark pill on the badge's right edge with the number in the state colour.
    const text = String(count);
    const w = 5 + text.length * 5;
    pen.beginPath();
    pen.rect(6, -11, w, 9);
    pen.fillStyle = "#101820";
    pen.fill();
    pen.lineWidth = 1;
    pen.strokeStyle = color;
    pen.stroke();
    pen.font = "bold 8px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = color;
    pen.fillText(text, 6 + w / 2, -6.3);
  }
  pen.restore();
}
