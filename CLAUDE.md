# Aftervolt: start here

Always read this file and [docs/context/STATUS.md](docs/context/STATUS.md). Everything else is read on demand: grep first, then read the relevant range.

## chef's standing rules

- State lives in the repo, not chat or memory. One STATUS file: current work, known bugs, next step. Replace stale lines, never append history.
- Always read CLAUDE.md and STATUS only. Everything else: grep first, then read the relevant range.
- If two docs disagree, stop and ask which wins.
- One task per thread. New ideas: add one line to `docs/context/BACKLOG.md` and carry on. Don't plan or build them unless chef names them as a ticket.
- Run only the tests the change touches, and the full suite once before the PR.
- No screenshots unless the layout is the point.
- Cheaper model for routine work.
- Update STATUS and add one Log line (`docs/context/LOG.md`) in the same PR. Report anything not run as NOT RUN.

## Read on demand (grep first)

| Need | File |
| --- | --- |
| Rules: docs, security, code, tests, git, merging, Codex review | `AGENTS.md` (read before your first commit) |
| Which file or function owns what | `docs/context/FILE_MAP.md` |
| Test commands, timings, suite sets, baselines | `docs/context/TESTING.md` |
| chef's choices, with dates | `docs/context/DECISIONS.md` (before changing direction) |
| One system's design notes | `docs/context/<system>.md` (index: `docs/context/README.md`) |
| Milestone plan: scope, dependencies, gates | `docs/aftervolt/roadmap.md` |
| Ideas that are not tickets | `docs/context/BACKLOG.md` |
| What each PR did | `docs/context/LOG.md` |
| History and old write-ups | `docs/aftervolt/roadmap-archive.md` (large, never read whole) |
| System specs | `docs/aftervolt/systems/*` (only when a ticket names one) |
