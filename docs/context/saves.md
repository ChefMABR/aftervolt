# Saves

- **File:** `frontier/save.js` (`exportSave` / `fromSave`). Schema version is 10 (M5.6 ticket 3 added `Sand` and `Glass` to every inventory and a `glassworks` slot in `industry`; ticket 2 added `Bricks`, a `kiln` slot and a `cabins` list); older saves load and gain zeros. Other new fields are optional (including `configuration.mapSettings`, validated on load by `mapgenSettings`). Grep before reading; the file is big.
- **A save is checked, not trusted.** Any new job, goal field, event or building needs a validation rule, or loading refuses with a message. Typical refusals: "resource node", "fabrication batch".
- **Rebuilds from the seed:** the map comes from `generatorVersion` and seed, so generators never change once shipped.
- **Accounting checks:** materials, boards, alloy and tool kits count `marketHeld(...)`; the treasury identity holds; escrow matches open orders plus accepted shipments; each shipment has at most one carrier.
- **Batch caps** (`industryCap`, `boardCap`) must allow extra batches such as goods and generator refills. Checks use the colony's batch duration, not batch 1 (fixed in #24).
- **Stakes morale** (`save.morale`) is written only with `stakes: true`; its length must match the crew (settlers are rebuilt before the check), and a stakes-off save carrying it is refused.
- **Bricks** (`bricks: true`): the kiln has no fixed map site (its tile is any open 2 x 2 near camp), bricks are accounted like alloy (kiln batches x 2 = kiln output + stored + carried + staged for cabins), and a cabin must sit on its own commissioned shelter. Clay nodes silt back (`CLAY_RECOVERY`) only in a bricks run, so a forged `bricks` flag fails the node check.
- **Glass** (`glass: true`, needs `bricks: true`): sand bars are built from the map and configuration in the constructor (`sand-bar-N`, after the map's own nodes), so they validate like any node. The glassworks has no fixed site either; it needs a commissioned kiln. Glass is accounted like bricks (glassworks batches x 2 = output + stored + carried + staged for cabins) and sand like clay. A glazed cabin's bill is `run.cabinCost()` (bricks plus `CABIN_GLASS` glass), not `CABIN_COST`.
- **Open gap:** `logistics.wood` has no validation (see STATUS and forestry.md).
- **Every PR:** save then load at intervals (the suites save every ~2,000 ticks) and compare. "Play unchanged" means saves identical to `main` apart from the new block.
- **Line endings:** many source files are CRLF. Rewriting with text-mode tools turns every line into a merge conflict.
