---
date: 2026-12-21
title: "markit v0.0.6"
release: true
---

## New features
- Local dev proxy (`eq serve --project <path> --proxy <upstream> --proxy-port 7340`) injects the overlay at runtime without adding `<script>` to project files. Handles HTML compression, CSP and redirect rewrites, assets, SSE, and WebSockets.
- Replace the Duplicate button with Delete all, matching every element with the same tag and exact class set and showing the match count.
- Layout-aware element fingerprints and layout-safe delete/delete-all rules in the drain skill.
- Automatic queue draining after tasks are queued, with `EQ_AUTO_DRAIN=0` opt-out. The queue play button is removed.
- `eq open` reuses an already open versions gallery tab via gallery presence tracking.
- Versions workflow infers style versus layout variants from the prompt and asks only when intent is unclear.
- Queued task fingerprints include visual style context (computed styles, pseudo-elements, and styled descendants) for design edits.

## Improvements
- Expanded test suite covering delete-all, layout normalization, auto-drain, gallery tab reuse, and the local proxy (41 tests).
- Added a self-contained demo app and workflow test checklist.

## Upgrade notes
- The agent skills are now split into `skill/drain/SKILL.md` (`markit-drain`), `skill/start/SKILL.md` (`markit-start`), and `skill/versions/SKILL.md` (`markit-versions`). Replace old copied skills with these folders.
- Existing Markit `<script>` tags are harmless; use the local proxy instead of adding script tags to project HTML.

[View this release on GitHub →](https://github.com/TibeDev/markit/releases/tag/v0.0.6)
