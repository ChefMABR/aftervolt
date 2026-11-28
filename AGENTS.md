# AGENTS.md: rules for every agent

Every agent tool (Claude, Codex, Copilot, Cursor, others) follows these rules. Start with [CLAUDE.md](CLAUDE.md) (chef's standing rules and where things live) and [docs/context/STATUS.md](docs/context/STATUS.md). This file holds rules only: grep it for the section you need. File map: `docs/context/FILE_MAP.md`. Test commands and timings: `docs/context/TESTING.md`.

## Docs

| File | Who updates it | When |
| --- | --- | --- |
| `docs/context/STATUS.md` | any PR that changes behaviour, known bugs or the next step | same PR; replace stale lines, never append history |
| `docs/context/LOG.md` | every PR | one line at the top, same PR |
| `docs/context/<system>.md` | the PR that touches that system | same PR; replace stale lines |
| `docs/context/DECISIONS.md` | whoever hears a choice from chef | same turn, with the date, in date order |
| `docs/context/BACKLOG.md` | anyone hearing a new idea | one line; do not plan or build it |
| `AGENTS.md`, `CLAUDE.md` | only for rule changes | same PR |

- STATUS is the only place for state (what is done, in flight, broken, next). Other docs point to it instead of repeating it.
- If two docs disagree, stop and ask chef which one wins, then fix the loser.
- Size budgets: `CLAUDE.md` plus `STATUS.md` under about 6 KB together; this file under 6 KB; a `docs/context/` note under 6 KB (grep-only files `FILE_MAP.md`, `DECISIONS.md`, `LOG.md`, `BACKLOG.md`, `TESTING.md` are exempt). Do not grow a note that is over budget; trim it when you touch it (list in `CODE_HEALTH.md`).
- Long history goes in `docs/aftervolt/roadmap-archive.md` (large: grep only, never read whole).
- CI fails a PR that changes code without touching `docs/context/STATUS.md`.

## Security: never commit

Secrets, API keys, tokens, passwords, `.env*`, private keys, certificates, personal data (emails, names beyond "chef"), save files from real play, or machine paths. Check `git status` before every commit; never `git add -A` blind. If a secret lands in a commit, tell chef at once; deleting it in a later commit is not enough. CI scans diffs for obvious secret patterns.

## Code

- Plain JavaScript; the game opens by double-clicking `index.html`, offline, no server. No build step until a ticket chef approves names one. No second runtime or engine.
- Rules (`frontier/*.js`) never touch the DOM or canvas. Art functions paint a 2D context; Pixi only composites.
- One vendored library: PixiJS in `vendor/` as shipped (minified UMD plus licence). Never edit a vendored file; upgrade by replacing it and noting the version in `FILE_MAP.md`. Any other library (GSAP, Howler.js...) needs chef's yes in `DECISIONS.md` first.
- New code goes in a new `frontier/<system>.js` module, not into a big file. Soft limits: a `frontier/*.js` file under 700 lines, a function under 150 lines. If a file you touch is over budget, do not make it bigger; list the split in `CODE_HEALTH.md`.
- Big files (`world.js`, `save.js`, `map.js`, `belts.js`, `crew.js`, `frontier-art.js`): `grep -n` first, then read a range.
- Do not renormalise line endings (CRLF in most `frontier/*.js`; `world.js` is LF with a BOM).
- No stray files: no scratch files, screenshots, logs, backups, `_backup/` folders or test output in the repo. No new top-level folder without chef's yes. Git history is the backup.

## Tests

- While working, run only the suites the change touches (`node tests/<name>.js`).
- Run the full suite (`node tests/run-all.js`) once before opening the PR, and put the result (`N/<total> pass`) in the PR.
- If `main` moves before you merge: merge `main` in and re-run the suites the new `main` commits touched.
- Report anything you did not run as NOT RUN, in the PR and in your reply.
- No screenshots unless the layout is the point of the ticket.

## Git and pull requests

1. GitHub (`kinkyrascal/aftervolt`) is the main copy; anything not merged to `main` does not exist. Work from a fresh clone.
2. `main` always works and changes only through a merged PR. Never push to `main`.
3. One task per thread, one branch and one PR per task. Use the branch your session assigns (`claude/...`); other tools may use `ticket/<short-name>`. At most 2 of your PRs open at once.
4. PR body in plain English chef can read without code knowledge: what changed, what the player will notice, tests run (or NOT RUN).
5. Merge: once checks pass and review is clean, the thread squash-merges its own PR (one commit per task). Fix conflicts by merging `main` in, never by force-pushing. Repo auto-merge is off.
6. Codex review before merge: Codex (`chatgpt-codex-connector`) reviews each PR a few minutes after it opens. Wait for that review and fix every real finding before merging. It re-reviews only on open or a `@codex review` comment.
7. While GitHub Actions is down (since 2026-11-27; the failing `run-all` check has no runner): merge `main` in, run the full suite locally, get a clean Codex review, squash-merge one PR at a time, and write "CI skipped" plus the local result in the PR. Lift this rule when Actions runs again.
8. Threads cannot delete branches or assign or request reviewers; do not try. chef deletes merged branches. There is no `gh` GraphQL: use the GitHub MCP tools to list or read PRs.
9. Stop only for a design decision chef must make. A PR that needs chef's OK (chef said so, or it changes the rules) waits for that OK before merging.
