# I1 Process industry and power storage (plan)

- **Status:** done (gate 2026-12-05); New Colony plays with `process: true`. Written 2026-11-28 under chef's standing OK.
- **Why:** after M6 the crew runs out of things to learn and do (v7 197 idle 72% on days 21-30), and wood, clay and fuel stay the limits. Process industry gives the crew water, a denser fuel with a co-product to manage, and stored power: more jobs, tier 4 research, and parts for the relay (M6.5).
- **Roadmap gate:** finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout.
- **Original design only.** Our own chain, names, numbers and art, nothing from other games (the held pitch's pole sizes cite one, so are not used).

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
3. Done. `water-works` (`frontier/water-works.js`): shore pump, water tank, clay pipe with spurs; piped fields +2 crops a harvest, a piped pot +1 stew.
4. Done. `retort` (`frontier/retort.js`): Wood 4 and Water 1 make Charcoal 3 (into the pit's bin) and Tar 1; a full tar tank (12) stops it and the pit burns again.
5. Done. `tar-goods` (`frontier/tar-goods.js`): the tar tank dips roofing felt (cabins, bunkhouses; morale) and insulated wire; a full tank asks the crew.
6. Done. `pole-tiers` (`frontier/pole-tiers.js`): line pole and pylon (3 at most) when no camp stake can power the pump.
7. Done. `leaching` (`frontier/leaching.js`): the ash pan catches the generator's ash; the leach makes grit (grit bricks) and lye.
8. Done. `wash-house` (`frontier/wash-house.js`): lamp oil and lye make soap; a worker starting a break washes (morale +4).
9. Done. `storage-cells` (`frontier/storage-cells.js`): the cell bench makes 4 cells (alloy, lye); the battery bank stores spare watts and gives up to 80 W to a shortfall.
10. Done. `fuel-manifold` (`frontier/manifold.js`): a second belt tap fills the retort's fire box after the generator and furnace; a fired batch runs 160 ticks. Schema 27.
11. Done. `process-gate` (`tests/process-gate.js`, `tests/process-gate-chains.js`): tier 4 keeps its pace (Water works about day 26 to 36), so v8 197, v8 4242 and v7 197 play 40 days with process on (people as with it off, v7 197 idle 21-30 about 20%), and copies taught on day 10 build the chains. Fixes: process site searches that find nothing retry a quarter day later (saved hold; v8 4242 spent 300 ms a tick); process sites and the pump's pole keep off the fuel belt's tiles, laid or planned (`processBlocked`); the pump searches the whole camp reach (24 nearest shores) with a relay stake when water is out of one stake's reach; the tank only where a pipe reaches; the tar tank up to 3 tiles from the retort and the bank up to 10 from the generator when crowded; a grit-blocked leach has its bin tipped on a spoil heap every half day (`leaching.gritTipped`, event `grit-tipped`); soap leaves owed cells their lye while the shelf holds soap. Gaps in STATUS.

Content after I1: about 40 items, 40 building types, 25 techs; need-led, the 60-item target is not chased.

## Scope notes

- Seasons come after I1 (chef, 2026-11-27): winter can then ask for stored water, fuel and charge.
- The pit's wood-feed save bug (STATUS) is not I1's; the retort has its own saves.
- M6.5 Relay uses cells, insulated wire and pylons.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); fluids join item accounting. Fields or a retort past the pipe's 40 tiles get no spur.
- `goals.js` is over budget: rules go in the I1 modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF. Pipes draw in the ground layer; art stays renderer-free.
