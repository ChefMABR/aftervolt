# iOS app plan (proposed 2026-11-28, waiting on chef)

chef asked (2026-11-28) to start the iOS app now, "more refined, optimised and more immersive" than the web version. Before this the roadmap had iOS "eventually", as a wrap near M7. Nothing here is built until chef approves this plan. State lives in [STATUS.md](../context/STATUS.md).

## What we start from (checked in the code, 2026-11-28)

- The game is plain JS with a PixiJS (WebGL) map and Canvas fallback, opened from `index.html` with no build step. The rules (`frontier/*.js`) never touch the screen, so they can run unchanged inside an app.
- **Touch:** one-finger drag pans and a tap selects (`world.js` pointer handlers). There is no pinch zoom (zoom is the mouse wheel, keys or the + and - buttons), no inertia, and no touch stand-in for hover, which is where names and power ranges live (the hover rule in [visuals.md](../context/visuals.md)). The build menu already takes tap-to-ghost, tap-to-place.
- **Saves:** the run autosaves every 5 s to `localStorage` (`aftervolt:autosave`), plus on page hide. Export is a file download; import is a file picker. On iOS, web storage inside an app can be cleared by the system when the phone is short of space, and a download link does nothing, so both need a native path.
- **Sound:** all synthesised with Web Audio (`sound.js`), started on the first tap. Fine on iOS once the audio session is set up (silent switch, other apps' music, interruptions such as a phone call).
- **Performance:** the sim pauses while the page is hidden. The big-map ground cache keeps up to 24 million pixels (about 96 MB), and the map draws at the screen's pixel ratio (iPhones are 3x), so both need iOS budgets. Pixi ran 83+ fps on a desktop RTX 3070; there is no phone number yet.
- **A plus for the app:** an app serves its files from its own local origin, not `file://`, so the `file://` limit on PNG textures in WebGL ([renderer.md](../context/renderer.md)) goes away inside the app.

## Options

| | Option | What it is | Verdict |
| --- | --- | --- | --- |
| A | **Capacitor app (recommended)** | The same game files inside a native iOS app (WKWebView, Apple's Safari engine) with small native plugins for haptics, storage, share sheet, status bar, splash, app lifecycle. One codebase: the web game and the app get every fix together, and the 110 test suites keep covering both. | Fastest to a good app, keeps the deterministic sim and tests, native feel where it counts. |
| B | Hand-built Swift shell | The same as A, but we write the Swift wrapper ourselves instead of using Capacitor. | No npm tooling, but more native code we own and cannot build or test in the cloud. Little gain over A. |
| C | Native rewrite (Swift with SpriteKit or Metal) | Rewrite 58 rule files and all the art in Swift. | Months of work, two games that drift apart, and it breaks the "no second runtime" rule. The best possible performance, but the sim is not the bottleneck (a tick is 0.02 to 0.08 ms). No. |
| D | Home-screen web app (PWA) | "Add to Home Screen" from Safari. | No App Store, no haptics (Safari has no vibration), storage cleared after weeks unused. Good only as a quick preview. |

Engines (Godot, Unity) were ruled out on 2026-11-25 and are not reopened here.

**Why A gives "better than the web version" anyway:** the refinement comes from the work listed below (touch, layout, haptics, audio, performance budgets, saves), and most of it improves the web game on phones and tablets too. The wrapper is the small part.

## What "immersive" means here (the targets)

1. **Touch that feels native:** one-finger pan with inertia, pinch to zoom about the fingers, two-finger pan, double-tap to zoom in, long-press for what hover shows on desktop (names, power range, what a building needs), tap to select. Every target at least 44 points. No page bounce, text selection, copy bubble or browser zoom.
2. **Full screen:** the map fills the screen edge to edge in landscape and portrait, the HUD sits inside the safe areas (notch, Dynamic Island, home bar), the status bar is hidden in play, the home bar fades. Panels become bottom sheets you reach with a thumb.
3. **Haptics** (light, rate-limited, off in settings): a tick on select and on placing a blueprint, a soft bump when a building finishes, a success pattern when a tech is learned, a warning on a forecast storm, pit fire or a crew question. Never on every frame or every haul.
4. **Audio:** sound respects the silent switch by default (option: play anyway), mixes with the player's music, pauses on a call or when the app goes to the background, and resumes cleanly.
5. **Performance:** 60 fps at zoom 1 on the default map (v8 seed 197) on chef's iPhone, measured for 10 minutes; 30 fps cap in Low Power Mode; pixel ratio capped at 2; cold start to the map under 3 s; memory under about 500 MB (iOS closes apps that use too much); no warm phone after 20 minutes. A 120 Hz option for ProMotion phones only if the numbers allow it.
6. **Saves you can trust:** autosave to the app's own files (not web storage), always saved when the app goes to the background or is closed, opens straight back into the last colony, export and import through the share sheet and Files. Named slots follow M7's save-slot plan.
7. **Offline:** everything ships inside the app; no network, no account, no tracking.
8. **First impression:** an app icon and launch screen in the game's art style, and a first-run tour that teaches touch (pinch, long-press) instead of mouse.

## Ticket list (one PR each, a lane beside the main roadmap)

| # | Ticket | Where the work runs | What it does |
| --- | --- | --- | --- |
| 1 | `touch-camera` | Cloud | Pinch zoom, two-finger pan, inertia, double-tap zoom, long-press info card; `touch-action: none` on the map. Playwright touch tests. Helps phone browsers today. |
| 2 | `phone-layout` | Cloud | Safe areas (`viewport-fit=cover`), landscape and portrait HUD, panels and build menu as bottom sheets, 44-point targets, no selection or callouts. Screenshots allowed (layout is the point). |
| 3 | `native-seam` | Cloud | One small `native.js`: `haptic(kind)`, `saveStore`, `share`, `onBackground`; on the web it falls back to today's behaviour (no haptics, `localStorage`, download). The game calls only this file, so the web build stays plain JS. Node tests. |
| 4 | `app-shell` | Cloud, then chef's Mac | One new top-level folder `app/` with `package.json`, Capacitor config and a script that copies the game files into `app/www` (not committed). On the Mac: create the Xcode project in `app/ios`, run in the iPhone Simulator. Nothing else in the repo changes and the web game still opens by double-clicking. |
| 5 | `device-baseline` | chef's Mac and iPhone | First run on chef's iPhone (free Apple ID is enough), Safari Web Inspector numbers: fps, memory, start time, battery over 20 minutes. Written into a new `docs/context/ios.md`. |
| 6 | `ios-performance` | Cloud, checked on the Mac | Budgets from ticket 5: pixel ratio cap, smaller ground cache on phones, 60 and 30 fps caps, stop drawing in the background, Pixi texture limits. |
| 7 | `ios-saves` | Cloud, checked on the Mac | Native file autosave, save on background, resume on launch, share-sheet export and Files import, old web saves still load. |
| 8 | `haptics-audio` | Cloud, checked on the phone | The haptic events above with a setting, audio session rules, interruptions. |
| 9 | `app-polish` | Cloud, checked on the phone | Icon, launch screen, status and home bar, orientation, touch tour. |
| 10 | `testflight` | chef's Mac, chef's Apple account | Build to TestFlight. Needs the paid Apple Developer Program (US$99 a year). App Store release is a later choice. |

**Gate (the app is "done" for this lane):** on chef's iPhone, the default map holds 60 fps at zoom 1 for 10 minutes, a colony survives the app being swiped away and reopened, pinch, pan, long-press and tap all work one-handed, haptics fire on the five events, and cold start is under 3 s.

## Where it slots

Roadmap order is chef's. Choices put to chef: a lane beside M6 Research now (one iOS ticket at a time, like the Look 2 lane; tickets 1 to 3 help the web game on phones at once), after M6 finishes (4 Research tickets left), at M7 as first planned, or a native rewrite instead. Recommended: the lane beside M6. Tickets 1, 2 and 6 touch `world.js`, which the Research tickets also touch, so each merges `main` in first.

## What needs chef or chef's MacBook Air

- **chef's yes, by approving this plan:** a new top-level folder `app/` (AGENTS.md needs a yes for that); npm and Capacitor as app-only tooling (the web game keeps no build step; DECISIONS needs a line); Capacitor plugins as the libraries allowed inside `app/` only.
- **chef's Mac, through Remote Control on it** (Claude Code drives it after chef approves the session): install Node if missing, create the Xcode project, run the Simulator, run on the iPhone over a cable, take Web Inspector numbers. The Mac must stay awake while it runs.
- **chef only:** sign in to Xcode with an Apple ID and pick it as the signing team; choose the app id (for example `com.<you>.aftervolt`) and the app's display name; plug in the iPhone and turn on Developer Mode once; later, decide on the paid Apple Developer Program for TestFlight; App Store listing, age rating and privacy answers if it ever ships.
- **Not on the Mac:** all game code, tests and docs, which stay in cloud threads as now.

## Open questions for chef (none block ticket 1)

- Which iPhone (model and iOS version)? The targets above assume iPhone 12 or newer on iOS 17 or later.
- iPad too? The same app runs there with little extra work; proposed as a later ticket, not in this lane.
- Landscape only, or portrait too? The plan does both; landscape first if one has to wait.
