# I1 Process industry and power storage (plan)

- **Status:** written 2026-11-28 under chef's standing OK (threads plan, merge and build). One PR per ticket, in order; opt-in with `process: true` until the gate turns it on for New Colony. chef can cut or reorder any ticket.
- **Why:** after M6 the crew runs out of things to learn and do (v7 197 idle 72% on days 21-30), and wood, clay and fuel stay the limits. Process industry gives the crew water, a denser fuel with a co-product to manage, and stored power: more jobs, tier 4 research, and parts for the relay (M6.5).
- **Roadmap gate:** finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout.
- **Original design only.** Our own chain, names, numbers and art, nothing from other games (the held pitch's pole sizes cite one, so are not used).

## What we measured (2026-11-28, New Colony flags, households, research, fog, 30 days)

- **v8 research was slow** (fixed by ticket 1): the lab came on day 13.9 (197) and 20.1 (4242), and bench tests waited behind station work.
- **v8 5150 stays at 4 people** and never builds a kiln or lab, so never learns the Drainage that fixes it (taught by hand: 6).
- **v7 197** learns all four by day 25.5, then has nothing to study (idle 53.9% off, 72.4% on).

## How process works

- **Fluids** (`frontier/fluids.js`, `save.fluids`, schema 21): Water, Tar and Lye in whole units, never carried by hand. Pipes are buried land tiles (walked and built over); tiles side by side are one network carrying one fluid (joining two is refused). Flow is capacity-based, not pressure. Every unit is counted: `made` is `held` in tanks or `used` (by use).
- **Finite sources:** a shore pump draws from its water body at a capped rate; a pond (under `POND_TILES` tiles) refills over `POND_REFILL_DAYS` and can run dry, a lake does not. The crew picks a lake when one is in reach.
- **Co-products stop machines:** a machine with two outputs stops when either has nowhere to go, says why with Locate, and the crew picks a fix (another tank, a use, or sell it to the caravan).
- **People first:** each chain ends in something the crew lives with: irrigated fields, a wash house, dry roofs, light in a brownout.

## Tier 4 techs (each about 3 to 5 days of lab work, samples from I1 chains where possible)

| Tech | Needs | Unlocks |
| --- | --- | --- |
| Water works | Drainage | shore pump, pipe, water tank; irrigated fields |
| Wood distilling | Coppicing, Water works | retort, tar tank |
| Tar works | Wood distilling | roofing felt, insulated wire |
| Line work | Power, Tar works | line pole (tier 2), pylon (tier 3) |
| Leaching | Water works | ash pan, leach, soap, grit bricks |
| Wash house | Leaching | wash house |
| Storage cells | Radio repair, Leaching | cell bench, battery bank |

## Tickets (one PR each; each building and item gets its art in its own ticket)

1. Done. `research-pace`: lab shifts rank with station work; v8 5150 builds a lab and passes 4 people.
2. Done. `process-registry`: the table above as tech rows, planned content, fluids in `content.js`.
3. Done. `water-works` (`frontier/water-works.js`): a shore pump on the bank (15 W while the tank has room), a water tank near the kitchen and fields, a clay pipe with spurs (`PIPE_TILES`). A piped field gives +2 crops a harvest; a piped pot takes 2 water for +1 stew.
4. Done. `retort` (`frontier/retort.js`): beside the pit (piped), with a tar tank. Wood 4 and Water 1 make Charcoal 3 and Tar 1; a full tar tank (12) stops it and the pit burns again.
5. Done. `tar-goods` (`frontier/tar-goods.js`): the tar tank dips felt (Reeds 2, Tar 2: 2 rolls; a cabin takes 1, a bunkhouse 2; wears 20 days, morale +5) and, when owed, insulated wire (Fittings 2, Tar 1: 2 coils). Full tank (2026-11-29): felt owed drains it; else a card asks to dip 4 spare rolls (crew's pick) or rest the retort.
6. Done. `pole-tiers` (`frontier/pole-tiers.js`): line pole (square 5 x 5, wire 12; Wood 3, Wire 2) and pylon (no square, wire 24; Stone 4, Boards 2, Wire 4), 3 at most, apart from the 4 camp stakes. Poles link when either wire reaches. With no stake left or none in reach of the pump, the crew raises a line pole over it, or a pylon first. The retort draws no power. Today the pump's stake always comes first.
7. Done. `leaching` (`frontier/leaching.js`): an ash pan by the generator catches 6 ash a charcoal burned (12 at most); the leach by the tank turns Ash 2 and Water 1 into Grit 2 and Lye 1, stopping on a full vat (8) or bin. A kiln batch with grit takes Clay 2, Grit 1. Piles keep at most 4 ash, 6 grit.
8. Done. `wash-house` (`frontier/wash-house.js`): near the tank (piped), Lamp oil 1 and Lye 1 make Soap 2 on its shelf (6, never hauled). A worker starting a break washes (1 soap, 1 water; morale +4, "washed" for a day). After dark the idle crew meets at its door (view only).
9. Done. `storage-cells` (`frontier/storage-cells.js`): the cell bench beside the generator makes a cell from Alloy 1 and Lye 1 (4 in all); the battery bank (Cells 4, Glass 2, Stone 2) holds 4 charcoals of power, charges at 40 W from spare watts while the generator keeps 2 charcoal, gives up to 80 W to a shortfall (so the workshop and pump ride out a brownout or an empty hopper), and a full bank leaves the generator idle. Glass moved from the cell to the bank's bill.
10. Done. `fuel-manifold` (`frontier/manifold.js`): with the belt, splitter and retort standing the crew fits a second tap one tile before the splitter's; its 60-tick inserter (sharing the belt's 20 W) lays belt charcoal in the retort's fire box (2 at most) only while the generator holds 2 and the furnace its reserve of 2, so the furnace and generator come first. A retort batch that burns one runs 160 ticks, not 240 (still 3 charcoal and 1 tar). Schema 27 (`save.manifold`). No art yet (BACKLOG).
11. `process-gate`: v8 197, v8 4242, v7 197, 40 days: a pond or intake limits two water users; a tar or lye blockage is named and resolved by the crew; a battery carries a brownout; a mid-chain save replays the same; people no fewer than with process off; v7 197 idle days 21-30 at most 54%. Then `process` on for New Colony.

Content after I1: about 40 items, 40 building types, 25 techs; need-led, the 60-item target is not chased.

## Scope notes

- Seasons come after I1 (chef, 2026-11-27): winter can then ask for stored water, fuel and charge.
- The pit's wood-feed save bug (STATUS) is not I1's; the retort has its own saves.
- M6.5 Relay uses cells, insulated wire and pylons.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); fluids join item accounting.
- `goals.js` is over budget: rules go in the I1 modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF. Pipes draw in the ground layer; art stays renderer-free.
