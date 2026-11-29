# Live co-op (host and join)

chef picked "host and join" on 2026-11-29 (DECISIONS). State lives in [STATUS.md](STATUS.md).

## How it works

- The host's browser runs the colony as usual. A friend opens the host's invite link (`?join=<id>`) and gets a copy of the colony that runs in lockstep.
- Lockstep works because the rules are deterministic (no `Math.random`, no clocks) and a save loads back into a colony that steps identically (checked to 190,000 ticks). So the guest loads the host's save once, then only needs the host's tick, speed and player commands, not a state stream.
- Player commands are the colony methods in `COOP_COMMANDS` (`coop-sync.js`). `installCoopHook` wraps them and `step` on the prototype: the host runs a command and sends it stamped with its tick; a guest's command goes to the host first and comes back to everyone stamped. Calls the rules make themselves (inside `step` or another command) are never sent. A new UI command must be added to `COOP_COMMANDS`, or the guest's click changes only the guest's copy until the next checksum resync.
- Every 5 s the host sends an FNV hash of its save; a guest whose save hashes differently at that tick asks for a snapshot. A guest more than 3,600 ticks behind does too.
- The guest never autosaves (`gameReady = false`) and gets its own colony back on Leave. New colony, Restart or Import on a guest leaves the game first. A new colony on the host reloads every guest.
- Cursors: each player sends its pointer tile, hovered site, selected site or worker, and blueprint ghost (`look`), at most every 50 ms; the host relays them. `coop.js` draws them on `.coop-layer` over `#map`, in the player's colour.

## The link

- WebRTC data channel, one per guest, host in the middle (a star): more players is `COOP_MAX_PLAYERS` (2 for now).
- Signalling: PeerJS's free public broker (`wss://0.peerjs.com/peerjs`), spoken to directly in `coop-link.js` (no library, so no vendored file). The broker only passes offers, answers and ICE candidates, and closes the socket of a client whose payload lacks PeerJS's fields (`type: "data"`, `connectionId`, `browser`; `CoopPeer.payload`). Checked against the live broker on 2026-11-29 (two tabs on the Vercel preview: join, guest command, cursor, identical saves).
- STUN: Google and Cloudflare (free). No TURN: two players both behind strict NATs (some mobile carriers) cannot connect. A free TURN would need an account; chef wants no spend.
- Saves travel in 16,000-character pieces (`coopFrames`).
- `?broker=ws://localhost:<port>/...` (localhost only) points the page at a stand-in broker; `tests/coop-page.js` runs one.

## Gotchas

- The host's tab must stay visible: a hidden tab pauses the sim (as before), so the guest waits.
- Both players need the same build. A page opened from a file links to the Vercel site.
- The host's speed and pause drive the game; the guest's speed control is disabled, its Pause only stops its own drawing.
