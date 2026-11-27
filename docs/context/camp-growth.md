# Camp growth

- **File:** `frontier/growth.js`; the `camp` goal ("Grow the camp") is opened in `goals.js`.
- **Why it exists:** every building except stockpiles and stakes is a single field (`farm`, `bench`, `workshop`, `power.generator`, `industry.charcoal/furnace`), so all 8 footprints stood by tick ~16,000 on v7 197 and nothing new was built.
- **Rules (after the drive, with spare hands and nothing wrong):**
  - a stockpile when fewer than 25% of slots are free;
  - a field beside the farm (cap 3, +4 crops a harvest) when the crew eats nearly every crop and the store is low;
  - a shelter (cap 4, 3 stone and 1 clay) while food is plentiful (at least 2 crops per worker, no kit owed). A settler joins with each: Wren, Tamsin, Oriel, Bram.
- **With `households: true`** (M5.8, [households.md](households.md)): fields and shelters follow crops made per day instead of stored crops, and storage grows at half free (only while an expansion slot is open). Housing is beds (`frontier/housing.js`): a shelter is built only when every bed is taken, and its settler walks in from the map edge later; a bunkhouse (4 beds) follows the 4 shelters.
- **Measured (v7 197, 200,000 ticks):** crew 4 to 8, structures 8 to 16.
- **Gotchas:** workers' names are checked against `FRONTIER_ROSTER` (founders then settlers) in saves and events. Loading rebuilds each commissioned shelter's settler before the crew check. `industry` is keyed by kind and saves expect exactly two entries, which blocks second machines.
- **Not built:** second furnace or pit (idle is demand-limited, wait for trade demand).
- **Tests:** `frontier-camp-growth` (~13 s), `frontier-settlers` (~21 s).
