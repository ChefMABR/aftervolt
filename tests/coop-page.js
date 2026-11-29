"use strict";

// Live co-op in two real browser pages (Playwright smoke, skipped without Playwright): a host page and a
// guest page connect over WebRTC through a local stand-in for the PeerJS broker (`?broker=`), the guest
// shows the host's colony, a guest command reaches the host, the guest's cursor shows on the host, and
// once the host pauses both copies match.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

let chromium;
try { ({ chromium } = require("playwright")); } catch { console.log("coop-page: skipped (no Playwright)"); process.exit(0); }

const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };

// A static file server plus a minimal WebSocket broker that relays { dst } messages like PeerJS's.
function startServer() {
  const server = http.createServer((request, response) => {
    const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname).replace(/^\/$/, "/index.html"));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  const clients = new Map();
  const frame = text => {
    const body = Buffer.from(text);
    const head = body.length < 126 ? Buffer.from([0x81, body.length])
      : body.length < 65536 ? Buffer.from([0x81, 126, body.length >> 8, body.length & 255])
        : Buffer.concat([Buffer.from([0x81, 127]), (() => { const size = Buffer.alloc(8); size.writeBigUInt64BE(BigInt(body.length)); return size; })()]);
    return Buffer.concat([head, body]);
  };
  server.on("upgrade", (request, socket) => {
    const id = new URL(request.url, "http://x").searchParams.get("id");
    const accept = crypto.createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const send = message => socket.write(frame(JSON.stringify(message)));
    if (clients.has(id)) { send({ type: "ID-TAKEN", payload: { msg: "ID is taken" } }); socket.end(); return; }
    clients.set(id, send);
    send({ type: "OPEN" });
    let buffer = Buffer.alloc(0);
    socket.on("data", chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 15;
        let length = buffer[1] & 127;
        let offset = 2;
        if (length === 126) { length = buffer.readUInt16BE(2); offset = 4; } else if (length === 127) { length = Number(buffer.readBigUInt64BE(2)); offset = 10; }
        if (buffer.length < offset + 4 + length) return;
        const mask = buffer.subarray(offset, offset + 4);
        const body = Buffer.from(buffer.subarray(offset + 4, offset + 4 + length));
        for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
        buffer = buffer.subarray(offset + 4 + length);
        if (opcode === 8) { socket.end(); return; }
        if (opcode !== 1) continue;
        const message = JSON.parse(body.toString());
        if (message.dst) clients.get(message.dst)?.({ ...message, src: id });
      }
    });
    socket.on("close", () => clients.delete(id));
    socket.on("error", () => clients.delete(id));
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

(async () => {
  const server = await startServer();
  const port = server.address().port;
  const broker = `ws://localhost:${port}/peerjs`;
  const browser = await chromium.launch({ args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.addInitScript(() => { try { localStorage.setItem("aftervolt:first-play", "done"); } catch { /* none */ } });
    const hostPage = await context.newPage();
    const errors = [];
    hostPage.on("pageerror", error => errors.push(`host: ${error.message}`));
    await hostPage.goto(`http://localhost:${port}/?broker=${encodeURIComponent(broker)}`);
    await hostPage.waitForFunction(() => globalThis.aftervoltCoop);
    await hostPage.click("#coop-toggle");
    await hostPage.click("#coop-host");
    await hostPage.waitForFunction(() => globalThis.aftervoltCoop.state().mode === "host");
    const link = await hostPage.inputValue("#coop-link");
    assert.match(link, /\?join=aftervolt-[a-z0-9]{8}$/);

    // A second browser context: its own storage, like a friend's browser.
    const friend = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const guestPage = await friend.newPage();
    guestPage.on("pageerror", error => errors.push(`guest: ${error.message}`));
    await guestPage.goto(`${link}&broker=${encodeURIComponent(broker)}`);
    await guestPage.waitForFunction(() => globalThis.aftervoltCoop?.state().mode === "guest", null, { timeout: 30000 });
    assert.match(await hostPage.textContent(".coop-players"), /Player 2/);
    await guestPage.waitForTimeout(1500);
    const ticks = async () => [await hostPage.evaluate(() => colony.tick), await guestPage.evaluate(() => colony.tick)];
    const [hostTick, guestTick] = await ticks();
    assert.ok(Math.abs(hostTick - guestTick) < 120, `the guest follows the host (${hostTick} vs ${guestTick})`);
    assert.equal(await guestPage.evaluate(() => speedControl.disabled), true);

    // A guest command reaches the host and comes back to the guest.
    const pace = await guestPage.evaluate(() => colony.setPace({ urgency: 2 }).urgency);
    assert.notEqual(pace, 2, "the guest's copy waits for the host");
    await hostPage.waitForFunction(() => colony.pace.urgency === 2);
    await guestPage.waitForFunction(() => colony.pace.urgency === 2);

    // The guest's cursor reaches the host and is drawn on its layer.
    const box = await guestPage.locator("#map").boundingBox();
    await guestPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await guestPage.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 10);
    await hostPage.waitForFunction(() => globalThis.aftervoltCoop.state().session.looks.get("p1")?.at);
    const inked = await hostPage.evaluate(() => {
      const layer = document.querySelector(".coop-layer");
      const data = layer.getContext("2d").getImageData(0, 0, layer.width, layer.height).data;
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
      return count;
    });
    assert.ok(inked > 50, `the guest's cursor is drawn on the host (${inked} pixels)`);

    // Paused, both copies settle on the same save.
    await hostPage.click("#pause");
    await guestPage.waitForTimeout(1500);
    const [hostSave, guestSave] = [await hostPage.evaluate(() => colony.exportSave()), await guestPage.evaluate(() => colony.exportSave())];
    assert.equal(guestSave, hostSave, "the copies match");
    assert.equal(await guestPage.evaluate(() => globalThis.aftervoltCoop.state().session.resyncs), 0);

    // Leaving gives the guest its own colony back; the host sees one player again.
    await guestPage.click("#coop-toggle");
    await guestPage.click("#coop-leave");
    assert.equal(await guestPage.evaluate(() => globalThis.aftervoltCoop.state().mode), "solo");
    assert.equal(await guestPage.evaluate(() => speedControl.disabled), false);
    assert.doesNotMatch(guestPage.url(), /join=/);
    await hostPage.waitForFunction(() => globalThis.aftervoltCoop.state().session.players.length === 1);
    assert.deepEqual(errors, []);
    console.log("coop-page: pass");
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
