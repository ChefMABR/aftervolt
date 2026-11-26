# Saves

- **File:** `frontier/save.js` (`exportSave` / `fromSave`). Schema version is unchanged since M5; new fields are optional so older saves load. Grep before reading; the file is big.
- **A save is checked, not trusted.** Any new job, goal field, event or building needs a validation rule, or loading refuses with a message. Typical refusals: "resource node", "fabrication batch".
- **Rebuilds from the seed:** the map comes from `generatorVersion` and seed, so generators never change once shipped.
- **Accounting checks:** materials, boards, alloy and tool kits count `marketHeld(...)`; the treasury identity holds; escrow matches open orders plus accepted shipments; each shipment has at most one carrier.
- **Batch caps** (`industryCap`, `boardCap`) must allow extra batches such as goods and generator refills. Checks use the colony's batch duration, not batch 1 (fixed in #24).
- **Stakes morale** (`save.morale`) is written only with `stakes: true`; its length must match the crew (settlers are rebuilt before the check), and a stakes-off save carrying it is refused.
- **Open gap:** `logistics.wood` has no validation (see STATUS and forestry.md).
- **Every PR:** save then load at intervals (the suites save every ~2,000 ticks) and compare. "Play unchanged" means saves identical to `main` apart from the new block.
- **Line endings:** many source files are CRLF. Rewriting with text-mode tools turns every line into a merge conflict.
