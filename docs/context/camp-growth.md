# Camp growth

- **File:** `frontier/growth.js`; the `camp` goal ("Grow the camp") is opened in `goals.js`.
- **Why it exists:** every building except stockpiles and stakes is a single field (`farm`, `bench`, `workshop`, `power.generator`, `industry.charcoal/furnace`), so all 8 footprints stood by tick ~16,000 on v7 197 and nothing new was built.
- **Rules (after the drive, with spare hands and nothing wrong):**
  - a stockpile when fewer than 25% of slots are free, on an expansion slot or, once homes and stations cover the map's slots, on open land within 7 tiles of camp (`stockpileSite` in `frontier/construction.js`, up to `CAMP_PILE_EXTRA` 3 more than the slots). Its wood and stone come from storage or straight from deposits;
  - a field beside the farm (cap 3, +4 crops a harvest) when the crew eats nearly every crop and the store is low;
  - a shelter (cap 4, 3 stone and 1 clay) while food is plentiful (at least 2 crops per worker, no kit owed). A settler joins with each: Wren, Tamsin, Oriel, Bram.
- **With `households: true`** (M5.8, [households.md](households.md)): fields and shelters follow crops made per day instead of stored crops, and storage grows at half free (only while there is open land for it). Housing is beds (`frontier/housing.js`): a shelter is built only when every bed is taken, and its settler walks in from the map edge later; a bunkhouse (4 beds) follows the 4 shelters.
- **Measured (v7 197, 200,000 ticks):** crew 4 to 8, structures 8 to 16.
- **Storage jam (fixed 2026-11-27, `tests/frontier-storage-jam.js`):** the map has 3 or 4 expansion slots, and by day 16 shelters and stations covered them on v8 197, with or without households. With the store full of goods and no wood or stone in it, the logistics goal waited for storage to free up for good (its budget counted stored wood and stone only) and held the camp goal behind it. Now the jam's stockpile goes on open land and gathers its own bill. v8 197 Rich without households, 30 days: jam samples 6 to 0; Standard: crew 5 to 8.
- **Gotchas:** workers' names are checked against `FRONTIER_ROSTER` (founders then settlers) in saves and events. Loading rebuilds each commissioned shelter's settler before the crew check. `industry` is keyed by kind and saves expect exactly two entries, which blocks second machines.
- **Not built:** second furnace or pit (idle is demand-limited, wait for trade demand).
- **Tests:** `frontier-camp-growth` (~13 s), `frontier-settlers` (~21 s).
