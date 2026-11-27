"use strict";

// Look 2 D1 `art-sprite-cache`: sprite sheets beside the code-drawn art. Display only, and
// optional: with no sheet (today, until the D2 pilot) every hook below returns false and the code
// art draws as before. A sheet is a `.js` file that calls `registerSpriteSheet({...})` with its
// image as a `data:` URI (file:// blocks PNG files in WebGL, renderer.md), so the game still opens
// by double-click. Art keeps painting a 2D context: a frame is drawn with `drawImage`, so Canvas
// and the WebGL bakes (pixi-renderer.js) show it the same way.
//
// A sheet:
//   registerSpriteSheet({
//     id: "pilot-items",                 // unique; registering the same id again replaces it
//     image: "data:image/png;base64,...",
//     frames: {
//       "item:Wood": { rect: [x, y, w, h] },                        // one frame
//       "worker:walk:south": { rect: [x, y, w, h], count: 4,         // a strip of 4 frames, left to right
//                              anchor: [0.5, 0.94], scale: 0.5 },   // anchor 0..1 of the frame; map units per pixel
//     },
//   });
//
// Keys: `item:<item>` (drawItemIcon: fits the 32 px icon box), `worker:<action>:<facing>` or
// `worker:<action>` (drawWorker: the body, anchored at the feet). A missing sheet, a broken image
// or a frame outside its image falls back to the code art for that key only.
const SPRITE_SHEET_FILES = []; // sheet files the page loads at start; empty until chef picks D2 art

const spriteSheets = (() => {
  const sheets = new Map(); // id -> { id, image, ready, failed, frames }
  const keys = new Map(); // key -> sheet id (the last sheet to name a key wins)
  const missing = [];
  let version = 0;
  let enabled = true;
  const changed = () => {
    version++;
    if (typeof itemIconCache === "object" && itemIconCache) itemIconCache.clear();
    // Icons already in the page (resource bar, build costs, Inventory) are images made once: point
    // them at the new art. Each carries its item in data-item (item-art.js).
    if (typeof document === "object" && typeof document.querySelectorAll === "function" && typeof itemIconUrl === "function") {
      for (const img of document.querySelectorAll("img.item-icon[data-item]")) img.src = itemIconUrl(img.dataset.item);
    }
    if (typeof render === "function" && typeof colony === "object") {
      try { render(); } catch { /* a page still starting draws on its own first frame */ }
    }
  };

  const number = value => typeof value === "number" && Number.isFinite(value);
  function cleanFrame(key, frame) {
    const rect = frame?.rect;
    if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(number) || rect[2] <= 0 || rect[3] <= 0) return null;
    const count = Number.isInteger(frame.count) && frame.count > 0 ? frame.count : 1;
    const anchor = Array.isArray(frame.anchor) && frame.anchor.length === 2 && frame.anchor.every(number) ? frame.anchor : [0.5, 1];
    const scale = number(frame.scale) && frame.scale > 0 ? frame.scale : 1;
    return { key, rect: rect.slice(), count, anchor: anchor.slice(), scale };
  }

  // Frames whose strip runs off the image are dropped once the image size is known.
  function fits(sheet, frame) {
    const [x, y, w, h] = frame.rect;
    return x >= 0 && y >= 0 && x + w * frame.count <= sheet.image.width && y + h <= sheet.image.height;
  }

  function register(def) {
    if (!def || typeof def.id !== "string" || !def.id || typeof def.image !== "string" || !def.image.startsWith("data:image/")) {
      console.warn("registerSpriteSheet: a sheet needs an id and a data:image/ URI; skipped");
      return null;
    }
    const frames = new Map();
    for (const [key, frame] of Object.entries(def.frames ?? {})) {
      const clean = cleanFrame(key, frame);
      if (clean) frames.set(key, clean);
      else console.warn(`registerSpriteSheet: ${def.id} frame ${key} has no usable rect; skipped`);
    }
    if (sheets.has(def.id)) drop(def.id);
    const sheet = { id: def.id, image: null, ready: false, failed: false, frames };
    sheets.set(def.id, sheet);
    for (const key of frames.keys()) keys.set(key, def.id);
    if (typeof Image !== "function") return sheet; // Node: no images, the code art draws
    const image = new Image();
    sheet.image = image;
    image.onload = () => {
      if (sheets.get(def.id) !== sheet) return;
      for (const [key, frame] of frames) {
        if (fits(sheet, frame)) continue;
        console.warn(`registerSpriteSheet: ${def.id} frame ${key} runs off the ${image.width}x${image.height} image; skipped`);
        frames.delete(key);
        if (keys.get(key) === def.id) keys.delete(key);
      }
      sheet.ready = true;
      changed();
    };
    image.onerror = () => {
      if (sheets.get(def.id) !== sheet) return;
      sheet.failed = true;
      console.warn(`registerSpriteSheet: ${def.id} image did not decode; the code art stays`);
    };
    image.src = def.image;
    return sheet;
  }

  function drop(id) {
    const sheet = sheets.get(id);
    if (!sheet) return false;
    sheets.delete(id);
    for (const [key, owner] of [...keys]) if (owner === id) keys.delete(key);
    if (sheet.ready) changed();
    return true;
  }

  // The frame for a key, if its sheet has decoded: { image, sx, sy, sw, sh, anchor, scale, count }.
  function frame(key, index = 0) {
    if (!enabled) return null;
    const sheet = sheets.get(keys.get(key));
    if (!sheet?.ready) return null;
    const f = sheet.frames.get(key);
    if (!f) return null;
    const i = ((Math.floor(index) % f.count) + f.count) % f.count;
    return { image: sheet.image, sx: f.rect[0] + i * f.rect[2], sy: f.rect[1], sw: f.rect[2], sh: f.rect[3], anchor: f.anchor, scale: f.scale, count: f.count };
  }

  // A script tag for a sheet file. A file that is missing or throws only logs: the code art stays.
  function loadFile(src) {
    return new Promise(resolve => {
      if (typeof document !== "object" || typeof document.createElement !== "function" || !document.head) return resolve(false);
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve(true);
      script.onerror = () => {
        missing.push(src);
        console.warn(`sprite sheet ${src} is missing; the code art stays`);
        resolve(false);
      };
      document.head.appendChild(script);
    });
  }

  return {
    register, drop, frame, loadFile,
    get version() { return version; },
    get enabled() { return enabled; },
    set enabled(on) { if (Boolean(on) !== enabled) { enabled = Boolean(on); changed(); } },
    get missing() { return missing.slice(); },
    // { id: { ready, failed, frames } } for tests and the console.
    report() {
      return Object.fromEntries([...sheets.values()].map(s => [s.id, { ready: s.ready, failed: s.failed, frames: [...s.frames.keys()] }]));
    },
  };
})();
const registerSpriteSheet = def => spriteSheets.register(def);
const spriteSheetVersion = () => (spriteSheets.enabled ? spriteSheets.version : -1);

// Paint a frame with its anchor at (x, y); `scale` multiplies the frame's own. False (nothing drawn)
// when no sheet has the key, so the caller draws its code art.
function drawSpriteAt(g, key, x, y, index = 0, scale = 1) {
  const f = spriteSheets.frame(key, index);
  if (!f || typeof g?.drawImage !== "function") return false;
  const w = f.sw * f.scale * scale, h = f.sh * f.scale * scale;
  g.drawImage(f.image, f.sx, f.sy, f.sw, f.sh, x - w * f.anchor[0], y - h * f.anchor[1], w, h);
  return true;
}

// Paint a frame fitted into a box (top left x, y), centred, aspect kept. False when there is none.
function drawSpriteBox(g, key, x, y, w, h, index = 0) {
  const f = spriteSheets.frame(key, index);
  if (!f || typeof g?.drawImage !== "function") return false;
  const k = Math.min(w / f.sw, h / f.sh);
  const dw = f.sw * k, dh = f.sh * k;
  g.drawImage(f.image, f.sx, f.sy, f.sw, f.sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

// `?sprites=off` shows the code art only, to compare side by side.
if (typeof location === "object" && typeof URLSearchParams === "function") {
  try { if (new URLSearchParams(location.search).get("sprites") === "off") spriteSheets.enabled = false; } catch { /* no query */ }
}
for (const file of SPRITE_SHEET_FILES) spriteSheets.loadFile(file);

if (typeof module === "object" && module.exports) module.exports = { spriteSheets, registerSpriteSheet, drawSpriteAt, drawSpriteBox, spriteSheetVersion };
