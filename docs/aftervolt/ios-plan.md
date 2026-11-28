# Aftervolt for iOS: native game plan (approved by chef 2026-11-28)

chef's direction (2026-11-28): a **separate, native iOS game**, not a wrap of the web game. It is the same game at heart (an AI crew builds a colony, a long and grindy climb through tech, then off-world), but made for iPhone players, with its own plan, in-app purchases and better visuals. The web game keeps its own roadmap and rules. chef approved this plan on 2026-11-28. State lives in [STATUS.md](../context/STATUS.md).

## What carries over from the web game, and what does not

- **Carries over, as design only:** the idea and the feel; the systems and why they work (`docs/context/*.md`: crew goals, hauling, power, research, households, stakes); balance numbers as a starting point; the lessons in the "gotcha" lines. The web game is the reference, not the source code.
- **Does not carry over:** the JavaScript rules, the Canvas and Pixi art code, the test suites. The iOS game gets its own code in Swift with its own tests.
- **Built differently on purpose:** sessions fit a phone (a few minutes at a time, with a clear "while you were away" summary), touch first, a progression paced for in-app purchases without pay-to-win, and art made as real sprite sheets instead of code-drawn shapes.

## Technology

| Part | Recommended | Why |
| --- | --- | --- |
| Language | Swift 6 | Apple's own, fast, safe, and Claude writes it well. |
| Map and animation | SpriteKit, with Metal shaders for ground, water, lighting and weather | SpriteKit handles thousands of animated sprites at 120 Hz on ProMotion phones and is built into iOS; Metal shaders give the Factorio-quality ground, night lights and smoke where SpriteKit alone is plain. A full custom Metal renderer is the fallback if a measured scene misses its budget. |
| Menus and HUD | SwiftUI on top of the map | Native sheets, lists, Dynamic Type, VoiceOver, dark mode, and the iOS look players expect. |
| Rules (the sim) | A Swift package `AftervoltCore` with no UI code: fixed ticks, seeded randomness, deterministic, saves as data | Same discipline as the web game (rules never touch the screen), so it can be tested without a phone and replayed exactly. |
| Saves | Files in the app's container, written on every pause and when the app leaves the screen; iCloud sync later | Survives the app being closed; no account needed. |
| Purchases | StoreKit 2, checked on the phone, no server of ours | Apple handles payment, refunds, Family Sharing and restoring. |
| Sound | AVAudioEngine with positional sound by camera | Machines get louder as you zoom in; respects the silent switch and other apps' music. |
| Haptics | Core Haptics patterns | Custom feel for placing, finishing, learning a tech, alarms. |

Options weighed and not recommended:

- **Share the web rules through JavaScriptCore** (native screen, JS rules underneath): faster to a first playable, but the iOS game then plays exactly like the web one and every rule change has to suit both, which is the opposite of what chef asked for.
- **Unity or Godot:** gives Android later from the same code, but they are engines rather than native iOS, they add licences and a second toolchain, and engines were ruled out on 2026-11-25. Kept only if chef wants Android at the same time.
- **Capacitor wrap:** rejected by chef on 2026-11-28.

## What "better visuals" and "more immersive" mean here (targets)

1. **Art as sprite sheets:** every building, machine, worker and item drawn as an animated sprite sheet (idle, working, damaged), at phone resolution with @2x and @3x versions. A style guide and an asset list come first. Who makes the art is chef's choice: AI generation, a hired artist, or Claude-made pixel art as placeholders. chef declined paid sprite tools before, so placeholders come first and nothing is bought without chef's yes.
2. **Lighting and weather:** a real day and night with light from every lamp and furnace, smoke and sparks as particles, rain and dust storms as shader passes, seasons tinting the map.
3. **Touch:** pinch to zoom, pan that coasts, double-tap zoom, long-press to inspect, drag to place a row of belts, a radial build menu under the thumb. Every target at least 44 points. Optional camera follow on a worker.
4. **Haptics and sound** as above, with settings to turn each off.
5. **Performance:** 120 fps on ProMotion phones and 60 fps elsewhere on a full mid-game base; 30 fps in Low Power Mode; cold start under 2 s; memory under 400 MB; no warm phone after 30 minutes. Measured in Instruments on chef's iPhone at each milestone gate.
6. **Phone sessions:** the colony keeps going while you are away (worked out on return from the saved state, capped at a set number of hours) with a "while you were away" card; notifications, only if the player turns them on, for a finished project or a crew question.
7. **Native feel:** safe areas, full-screen landscape and portrait, Dynamic Type, VoiceOver for menus, reduced motion respected, iCloud saves (later), Game Center achievements (later).

## In-app purchases (chef decides the model)

Recommended: **free to download, one purchase unlocks the full game** when the first powered machine runs (chef agreed 2026-11-28), plus **optional cosmetic packs** (building skins, crew outfits, colony banners). No energy timers, no paid speed-ups, no loot boxes: they fight a long, grindy builder and players review them badly. Later worlds are sold as expansions (chef, 2026-11-28).

Alternatives for chef: a paid app with no purchases; free with expansions per world; a subscription (not recommended for this genre).

Needs from chef before any purchase can go live: the paid Apple Developer Program (US$99 a year), the Paid Apps agreement, tax and banking forms in App Store Connect, prices per product, and a privacy policy page. Purchases can be built and tested in Xcode with a local StoreKit file before any of that.

## iOS milestones (its own roadmap; one PR per ticket)

| ID | Milestone | Scope | Gate |
| --- | --- | --- | --- |
| D0 | Game design (before any code; draft for chef: https://claude.ai/artifact/358M1iaAwpjbG3vG16mP6p) | The iOS game's own design doc for chef to shape: core loop and a 5-minute session loop, the crew and what the player controls, world 1's resources, items, buildings and tech tree, progression pace and where the full-game unlock sits, events and stakes, what differs from the web game, off-world later | chef approves the design doc; N1 to N8 are then written from it. Reordered 2026-11-28 for colony life (People before saves and purchases). |
| N0 | Setup | Repo rules and STATUS, Xcode project, `AftervoltCore` package, test target, style guide and asset list, how threads build and test (below) | An empty map scene runs on chef's iPhone at 120 or 60 fps, and core tests pass on the Mac. |
| N1 | Core sim | Ticks, seeded map generator made for phones, crew with goals, gathering, hauling, stockpiles, building, food | Four workers on a new map feed themselves for 3 days and build a workshop with no player input; a save and reload matches unbroken play. |
| N2 | The look | SpriteKit map, Metal ground and water, camera and gestures, day and night, placeholder sprite sheets with animation, layered colonist sprites so people look distinct | A colony of 50 animated sprites holds the frame budget for 10 minutes on chef's iPhone. |
| N3 | Touch UI | SwiftUI HUD, resource bar, inspect and person sheets, map configurator with live preview, radial build menu, blueprints the crew builds, alerts with Locate, haptics, sound | chef places three buildings one-handed and the crew builds them; every alert jumps the camera. |
| N4 | Industry | Power, furnace, belts, machines, splitters, throughput view, machine-only recipes, the lab and research kits for tiers 1 to 4 | A belt line runs, shows a blocked output, and recovers; the colony makes a tier 4 kit with no player input. |
| N5 | People | Needs beyond hunger, personalities, life goals, free time, relationships, talk, shared meals and gatherings (D0 "Colonists are people") | Over 3 days every colonist has free time, talks with others, and one gathering happens unprompted. |
| N6 | Saves and away time | File saves, resume on launch, "while you were away", notifications opt-in | A colony survives being swiped away; 3 hours away gives the same result as 3 hours played. |
| N7 | Purchases | StoreKit 2, the unlock and one cosmetic pack, restore, the paywall screen | Buy, restore and refund all work in the StoreKit test file and in TestFlight's sandbox. |
| N8 | Depth | Research kits for tiers 5 to 8, households, wages, market and shops, colonists' own homes, meetings, stakes and caravan trade | The crew uses a learned tech to fix a measured bottleneck. |
| N9 | Launch | Real art pass, onboarding, App Store page, privacy answers, age rating, TestFlight beta | App Review passes. |
| Later | Growth | Home interiors and pets (free update), off-world, iCloud saves, Game Center, iPad layout, widgets | Planned when N9 is done. |

## How the work runs

- **Repo:** `kinkyrascal/aftervolt-ios` (private; chef created it and added it to the project on 2026-11-28) keeps the two games' rules apart; this repo's AGENTS.md (plain JS, no second runtime) stays true for the web game. The iOS repo gets its own CLAUDE.md, AGENTS.md and STATUS in N0.
- **Cloud threads:** write Swift, tests and docs, and open PRs. chef allowed `download.swift.org` on 2026-11-28, so a cloud thread can install the Swift toolchain on Linux and build and test `AftervoltCore` there (no SpriteKit, SwiftUI or StoreKit on Linux: those build only on the Mac).
- **chef's MacBook Air through Remote Control** (Claude Code on the Mac, after chef approves each session): Xcode builds, the iOS Simulator, running on the iPhone over a cable, Instruments for fps, memory and battery, UI tests. The Mac must be awake and plugged in while it runs. Swift and Xcode builds are heavy on a MacBook Air; expect a few minutes per full build.
- **CI:** GitHub Actions is down for the web repo; when it runs, a macOS runner can build and test the iOS repo (macOS minutes cost more). Until then, the Mac is the check.
- **chef only:** sign in to Xcode with an Apple ID and pick the signing team; choose the bundle id (for example `com.<name>.aftervolt`) and the store name; turn on Developer Mode on the iPhone once; decide the purchase model and prices; join the paid Apple Developer Program before TestFlight and purchases; App Store Connect agreements, tax and banking; approve any art spending.

## Honest cost

The web game took many threads to reach M6. The iOS game rebuilds the core from scratch, so N0 to N4 is a long stretch before it matches the web game's depth, and the two games will drift apart by design. Each milestone gate is a playable build on chef's phone, so progress shows early.

## Open questions for chef

1. ~~The rules~~: decided 2026-11-28, a fresh Swift sim.
2. The purchase model (recommendation above).
3. Which iPhone and iOS version? The targets assume iPhone 13 or newer on iOS 18 or later.
4. Who makes the final art (placeholders first either way)?
5. Android ever? It changes the technology choice only if it is wanted soon.
6. How the web game's roadmap continues alongside (recommended: unchanged, M6 carries on).
