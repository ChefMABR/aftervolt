# Forestry

- **File:** `frontier/forestry.js` (PR #30, in review; check STATUS for merge state).
- **Asked by chef 2026-11-26:** plant trees from seeds the felled trees drop.
- **Rules:** felled stands drop 0 to 2 seeds; the `replant` goal (ranks above ambition only) plants them; a planted seed is a `grove-x-y` wood node that grows into 4 wood after 2 sim days; at most 8 planted; felled planted stands are replanted in place.
- **Effect:** more wood shifts v5 197 timelines (district opens at ~94.6k instead of ~78.9k; suite bounds moved to 97k).
- **Gotcha:** the pit's wood feed (`logistics.wood`) has no save validation, so planted stands are kept out of the feed (`belts.js`). Fix the save checks before letting them feed the pit.
