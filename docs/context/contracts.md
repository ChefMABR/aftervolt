# Contracts (M5.7)

- **File:** `frontier/contracts.js` (loaded last, after `bricks.js`). State is `market.contracts` `{ nextId, current, log }`, created on first use, so a run without contracts saves as before. Opt-in with `contracts: true` in the configuration (like `bricks`); the page turns it on in the last ticket.
- **Model:** each caravan visit posts one contract on the Goals pane card: 4 to 7 alloy or 6 to 9 boards (seeded from the seed and the visit number), paid at the standing bid plus half again (`reward = ceil(quantity x price x 3/2)`). The operator accepts or declines; an unanswered offer lapses when the caravan leaves. An accepted contract is due on the **next** visit (the caravan camps one day in three, so "in 3 days"): goods handed over while it is camped. No new offer while one is open.
- **Why the operator answers:** the crew never takes a deal on its own, so a run nobody touches plays as before. The contract is the operator's lever on the trade economy.
- **Save check:** `validContracts` refuses a forged reward, item, status or visit, and any contracts block in a run without `contracts: true`. Events `contract-*` have no worker.

## Tickets (written 2026-11-27, no choice for chef: the design follows the M5 plan and the operator-voice pattern)

1. `contract-offers` (done 2026-11-27): offer, accept, decline, lapse, fail, card, save check. Accepted contracts fail at the next departure for now.
2. `contract-delivery`: an accepted contract adds its goods to what the bench and furnace make (above the reserves, spare hands) and keeps them out of ordinary sales; on the due visit the crew sells exactly that many at the contract price through the existing orders and shipments; a payout or a missed deadline closes it (`filled`, `failed`) with a radio line. `tests/frontier-contracts.js` grows a delivered contract.
3. `contract-gate`: page turns `contracts: true` on for New Colony; a gate test plays v5 197 (goods on) and the crew fills at least one accepted contract; HUD shows the card's history; docs.

Open after the three: spend the treasury (ration drop, spare part, survey), caravans with personalities, clear land for goods wood (all M5.7 items in `expansion.md`).
