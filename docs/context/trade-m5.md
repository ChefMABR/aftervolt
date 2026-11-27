# Trade (M5)

- **File:** `frontier/market.js` (loaded last). Spec: `docs/aftervolt/systems/10-economy.md`. Plan: https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx
- **Model:** a visiting caravan is the counterparty; 0 starting credits; the crew trades on its own within a budget and the operator can cancel any colony order. Treasury identity: `treasury + escrow === earned - spent`.
- **Orders:** escrow on placement, best price then oldest, minimum and partial fills, cancel and expiry release escrow.
- **Post and caravan:** `requestTradePost` marks a post on an edge site (4 wood, 2 stone). The caravan camps one day every 3 days, posts standing orders (`CARAVAN_OFFERS`), and waits at most half a day for loads owed. Fills become shipments of up to 3, hauled by workers.
- **Trade goal:** sell only above reserves (`tradeReserve`), buy only the space survey's shortfall, commit at most half the treasury. Every order records its `why`.
- **Failures:** closed route, missing stock or an early-leaving caravan fail the shipment visibly, return escrow and cargo, and name who recovers it. `tests/frontier-trade-failures.js` is the M5 gate.
- **Goods (ticket 5):** after the drive, spare hands make extra boards and alloy while wood and ore left in reach stay at least 6 and 3, up to 6 boards and 4 alloy above reserves. `tradeGoods: false` in a configuration turns it off (older suites use it).
- **Measured:** v5 197 sells 36 credits of goods then buys wood and ore; v7 197 sells one board (wood-limited); v6 4242 nothing.
- **Open:** caravan contracts are built in [contracts.md](contracts.md) (M5.7). Clearing land for goods wood approved 2026-11-26, not built.
- **Tests:** `frontier-market`, `-trade-post`, `-trade-goal`, `-trade-failures`, `-trade-goods`.
