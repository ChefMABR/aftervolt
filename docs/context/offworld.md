# Off-world (late game; placement approved by chef 2026-11-26)

- **Why:** chef wants the colony to go off-world later, like the big factory games (2026-11-26). Our twist stays: the AI crew decides and builds; the operator approves and steers.
- **Placement:** chef: "off world is later" (2026-11-26). Keep it after I4; ticket list still needs approval before code.
- **Pacing:** progression is long and grindy (chef, 2026-11-26). Off-world is late game: it needs the relay restored (M6.5), freight (I2), robots (I3) and precision parts (I4). A first launch should take many in-game weeks of industry, not days.
- **Original design only.** No code, data, art or text from any other game.

## Milestone O1 Off-world (after I4 Advanced fabrication, before M7 Polish)

The restored relay picks up a signal from an outpost world. The crew builds a launch pad, assembles and fuels a lander, and sends volunteers with a starter kit. The outpost is a second map made by the v8 generator with a planet profile (see [map-generation.md](map-generation.md)): no trees, ice for water, rich ore, cold nights all the time. The outpost crew must live on scrap, ice and stored power, and both colonies trade by scheduled launches.

| # | Ticket | What it does |
| --- | --- | --- |
| 1 | `worlds-save` | Save holds several worlds; one shows on screen, all tick; perf measured with two colonies. No new content |
| 2 | `planet-profiles` | v8 settings gain planet profiles (homeworld, dust moon, ice world): biome table, resources, day length, hazards |
| 3 | `launch-pad` | Launch pad and lander parts from I4 goods; a long "Prepare a launch" goal with visible progress; countdown and launch |
| 4 | `outpost-crew` | Volunteers chosen from settlers (M5.8), starter kit, outpost goals without wood (scrap, ice, solar, batteries) |
| 5 | `interworld-cargo` | Scheduled launches both ways; each side's pressure ledger decides what to send; costs fuel and parts |
| 6 | `world-switcher` | Switch view between worlds, one radio feed with both, outpost card on the home map |
| 7 | `offworld-gate` | On a fixed seed the crew launches on its own, the outpost survives 20 days and ships something home that the homeworld uses |

- **Later (O2, own plan):** more outpost worlds and an orbital station that holds cargo between them.
- **Saves:** schema change in ticket 1; old saves load as a single world.
