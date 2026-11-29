"use strict";

// Live co-op, the link between browsers: one WebRTC data channel per guest, set up through PeerJS's free
// public broker (0.peerjs.com), spoken to directly over a WebSocket, so there is no library and no server
// of ours. The broker only passes the two browsers' connection offers; game messages go browser to
// browser. Free STUN servers (Google, Cloudflare) find each browser's public address. There is no TURN
// relay, so two players both behind strict networks (some mobile carriers, some offices) cannot connect.
// `?broker=ws://...` points a test page at a local stand-in broker (tests/coop-page.js).

const COOP_BROKER = "wss://0.peerjs.com/peerjs";
const COOP_ICE = Object.freeze([
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "stun:stun.cloudflare.com:3478" },
]);
const COOP_CHUNK = 16000; // characters per data channel message; Safari's limit is about 64 KB
const COOP_HEARTBEAT_MS = 5000;

function coopRandom(length = 8) {
  const letters = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => letters[byte % letters.length]).join("");
}

// A message as data channel frames: small ones as one JSON text, big ones (saves) in numbered pieces
// "~<pieces left>|<text>". The channel is ordered, so pieces arrive in turn.
function coopFrames(message) {
  const text = JSON.stringify(message);
  if (text.length <= COOP_CHUNK) return [text];
  const count = Math.ceil(text.length / COOP_CHUNK);
  return Array.from({ length: count }, (_, i) => `~${count - 1 - i}|${text.slice(i * COOP_CHUNK, (i + 1) * COOP_CHUNK)}`);
}

class CoopReader {
  parts = [];
  // A frame in; the whole message out once its last piece is in, else null.
  feed(frame) {
    if (frame[0] !== "~") return JSON.parse(frame);
    const bar = frame.indexOf("|");
    this.parts.push(frame.slice(bar + 1));
    if (frame.slice(1, bar) !== "0") return null;
    const text = this.parts.join("");
    this.parts = [];
    return JSON.parse(text);
  }
}

// The broker connection: our id there, and relayed OFFER / ANSWER / CANDIDATE messages.
class CoopBroker {
  constructor({ id, url = COOP_BROKER, onSignal, onClose = null }) {
    this.id = id;
    this.url = url;
    this.onSignal = onSignal;
    this.onClose = onClose;
    this.socket = null;
    this.beat = null;
  }

  open(timeoutMs = 12000) {
    return new Promise((resolve, reject) => {
      const address = `${this.url}?key=peerjs&id=${encodeURIComponent(this.id)}&token=${coopRandom(10)}&version=1.5.4`;
      const socket = new WebSocket(address);
      this.socket = socket;
      let opened = false;
      const timer = setTimeout(() => { if (!opened) { reject(new Error("The co-op broker did not answer.")); this.close(); } }, timeoutMs);
      socket.onmessage = event => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === "OPEN") {
          opened = true;
          clearTimeout(timer);
          this.beat = setInterval(() => this.post({ type: "HEARTBEAT" }), COOP_HEARTBEAT_MS);
          resolve(this);
        } else if (message.type === "ID-TAKEN" || message.type === "ERROR") {
          clearTimeout(timer);
          reject(new Error(message.payload?.msg ?? "The co-op broker refused the connection."));
          this.close();
        } else if (message.src) this.onSignal(message);
      };
      socket.onerror = () => { if (!opened) { clearTimeout(timer); reject(new Error("Could not reach the co-op broker.")); } };
      socket.onclose = () => {
        clearInterval(this.beat);
        if (opened) this.onClose?.();
      };
    });
  }

  post(message) {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message));
  }

  signal(type, dst, payload) { this.post({ type, dst, payload }); }

  close() {
    clearInterval(this.beat);
    const socket = this.socket;
    this.socket = null;
    if (socket) { socket.onclose = null; socket.close(); }
  }
}

// One browser-to-browser connection and its data channel.
class CoopPeer {
  constructor({ remote, broker, connectionId = `c${coopRandom(10)}`, onMessage, onOpen = null, onClose = null }) {
    Object.assign(this, { remote, broker, connectionId, onMessage, onOpen, onClose });
    this.reader = new CoopReader();
    this.channel = null;
    this.closed = false;
    this.waitingCandidates = [];
    this.pc = new RTCPeerConnection({ iceServers: COOP_ICE });
    this.pc.onicecandidate = event => {
      if (event.candidate) this.broker?.signal("CANDIDATE", remote, this.payload({ candidate: event.candidate.toJSON() }));
    };
    this.pc.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(this.pc.connectionState)) this.close();
    };
  }

  wire(channel) {
    this.channel = channel;
    channel.onopen = () => this.onOpen?.(this);
    channel.onclose = () => this.close();
    channel.onmessage = event => {
      let message;
      try { message = this.reader.feed(event.data); } catch { return; }
      if (message) this.onMessage(message, this);
    };
  }

  // The guest's side: offer a channel to the host.
  async call() {
    this.wire(this.pc.createDataChannel("aftervolt", { ordered: true }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    this.broker.signal("OFFER", this.remote, this.payload({ sdp: this.description(), label: this.connectionId, reliable: true, serialization: "json" }));
  }

  // The host's side: answer a guest's offer.
  async answer(payload) {
    this.pc.ondatachannel = event => this.wire(event.channel);
    await this.pc.setRemoteDescription(payload.sdp);
    await this.flushCandidates();
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    this.broker.signal("ANSWER", this.remote, this.payload({ sdp: this.description() }));
  }

  // The public broker drops the socket of a client whose payload is not shaped like PeerJS's own.
  payload(fields) {
    return { ...fields, type: "data", connectionId: this.connectionId, browser: "aftervolt" };
  }

  description() {
    const { type, sdp } = this.pc.localDescription;
    return { type, sdp };
  }

  async signal(message) {
    if (message.type === "ANSWER") {
      await this.pc.setRemoteDescription(message.payload.sdp);
      await this.flushCandidates();
    } else if (message.type === "CANDIDATE") {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(message.payload.candidate).catch(() => {});
      else this.waitingCandidates.push(message.payload.candidate);
    } else if (message.type === "LEAVE" || message.type === "EXPIRE") this.close();
  }

  async flushCandidates() {
    for (const candidate of this.waitingCandidates.splice(0)) await this.pc.addIceCandidate(candidate).catch(() => {});
  }

  open() { return this.channel?.readyState === "open"; }

  send(message) {
    if (!this.open()) return;
    for (const frame of coopFrames(message)) this.channel.send(frame);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.channel?.close(); } catch { /* already closed */ }
    try { this.pc.close(); } catch { /* already closed */ }
    this.onClose?.(this);
  }
}

if (typeof module !== "undefined") module.exports = { coopFrames, CoopReader, COOP_CHUNK };
