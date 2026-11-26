# Goals and crew AI

- **Files:** `frontier/goals.js` (`reassessColony`, goal completion, `waitStatus`), `crew.js` (`decide`, `step`), `pressure.js`, `space.js`, `idle.js`.
- **Shape:** the crew has no player orders. `reassessColony` fires on food, a jammed delivery or a full stockpile and picks a goal. Every goal keeps its `why` and, for growth goals, a resource `basis` (shown in the Goals pane).
- **Rank:** food, a blocked delivery and a short timber stand come first. Trade, replant and camp growth each rank above an open ambition target, which steps aside. A district still staging steps aside when buying from the caravan covers the shortfall. With `stakes: true`, Lift spirits (`spirits`, frontier/morale.js) sits after the short timber stand and before every growth goal; an open ambition steps aside. Check `reassessColony` for the exact order.
- **Ambition:** "Raise food output" until six harvests, then "Raise alloy output". Known bug: it never closes with 8 workers (see STATUS).
- **Pressure:** read-only ledger of wood, ore and power (owed, on hand, in reach). Tools wear after 3 uses (`TOOL_WEAR_USES`), spare-kit floors keep kits ready, post-drive kits are made at the powered workshop.
- **Space:** when the crew waits on "needs new land", `spaceSurvey()` compares compacting, clearing land near camp, buying from the caravan and proposing a district. A district needs the operator's Approve.
- **Idle labels:** a worker names a held slot only when it has work queued (`slotQueued`); `stationsAtTarget()` says every station met its target. Idle is demand-limited, not slot-limited.
- **Tests:** `frontier-ambition` (~80 s), `-pressure`, `-pressure-goal`, `-space`, `-clear-land`, `-district`, `-district-open`, `-growth-why`, `-idle-label`, `-continuity`, `-morale-effects`.
