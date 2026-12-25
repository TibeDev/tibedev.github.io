---
date: 2026-12-16
title: "markit v0.0.2"
release: true
---

New features:
- Paste one `<script src="http://127.0.0.1:7331/inject.js?project=<projectId>"></script>` snippet into your site. The bookmarklet is removed.
- Configure any agent CLI for the queue panel's play button with `eq init --drain-cmd`, `EQ_DRAIN_CMD`, or the opencode fallback.
- Added `eq versions --clear`; the `markit-versions` skill clears previously published versions before publishing a new batch.
- Added `--state-dir` / `EQ_STATE_DIR` support across the CLI, bridge, spawned drain commands, and skills.

Improvements:
- Hardened queue writes with lock serialization, stale lock recovery, and concurrent-writer tests.
- Bridge accepts the origin saved by `eq init --origin`; spawned drain commands receive `EQ_CLI`, `EQ_PROJECT`, `EQ_PROJECT_ID`, and `EQ_STATE_DIR` and run in the project root.
- Switched README to a structured quick start and refreshed screenshots.

Bug fixes:
- Concurrent queue updates no longer lose queued tasks.
- Gallery version buttons keep `aria-pressed` in sync with the active variant.

[View this release on GitHub →](https://github.com/TibeDev/markit/releases/tag/v0.0.2)
