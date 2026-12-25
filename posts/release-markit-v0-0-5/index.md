---
date: 2026-12-17
title: "markit v0.0.5"
release: true
---

## New features

- **Inline text editing and duplicate element actions** — the overlay popup adds **Text** and **Duplicate** beside **Edit** and **Delete**. Text edits work in place on plain-text elements and text-like form controls; duplicate queues cloning the element after the original. The drain skill handles `text` and `duplicate` tasks.
- **Per-project auth tokens** — `init` generates a random token stored in `project.json`. Project pages, scripts, previews, and API routes require it (`X-EQ-Token` header or `token` query). `eq url` prints the tokenized gallery URL and snippet without re-running init.
- **Multi-project bridge** — `eq serve --all` serves every initialized project from one bridge, discovers projects lazily, and lists them on the root page. `serve --project` still serves a single project.
- **Gallery size previews** — publish variants with repeatable `--size "Label=WxH"` flags. The gallery shows size buttons alongside `Full` and scales each preview to the prepared viewport size.
- **Version opinion prompt** — `markit-versions` asks the user's opinion on every published version through the agent's question UI, with a `Decline to answer` option.
- **Gallery auto-reload and floating overlay** — an open gallery reloads automatically when versions are published or cleared. The overlay floats above the browser viewport in gallery previews instead of inside the preview iframe, and picking works across scaled previews.

## Improvements

- Extracted theme tokens, page CSS, templates, layout renderer, and gallery client script into `web/`.
- Size buttons are rendered once client-side; size keys include labels and dimensions.
- Removed wildcard CORS from HTML pages; API and injected scripts keep token-aware CORS headers.

## Bug fixes

- Fixed queue deletion racing the 3-second polling refresh, which could duplicate the empty state and leave counts stale.

## Breaking changes

- **Token required for all project routes and snippets.** Old `inject.js?project=<projectId>` snippets without a token stop working. Re-run `eq init` or `eq url --project "$PWD"` and replace the snippet in your site, and use the tokenized gallery URL.
- `eq serve` now requires exactly one of `--project <path>` or `--all`.

## Maintenance

- Added the MIT license.
- Added feature plan and queue/edit speed research under `plans/` and `research/`.
- Expanded test coverage to 32 tests.

[View this release on GitHub →](https://github.com/TibeDev/markit/releases/tag/v0.0.5)
