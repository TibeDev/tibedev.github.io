---
date: 2026-11-12
title: "Arc v0.1.3"
release: true
---

**Full Changelog**: https://github.com/TibeDev/arc-editor/compare/v0.1.2...v0.1.3

## Plugin API
- Expanded plugin API with editor and workspace operations.
- Added language provider support for completions, hover, definitions, references, rename, and diagnostics.
- Added plugin-managed processes, terminals, sockets, and HTTP requests.
- Added MCP client support for tools, resources, and prompts.
- Added plugin storage, configuration, and secrets APIs.
- Added commands, keybindings, status items, panels, and context menus.
- Added Git, task, testing, debugging, and authentication integrations.
- Added an API Tester plugin with automated API checks and test results.

## Performance and Stability
- Reduced unnecessary editor context creation.
- Optimized plugin process output buffering and batching.
- Improved terminal history replay.
- Batched filesystem watcher events.
- Avoided duplicate workspace scans.
- Improved plugin loading and initialization.
- Prevented disabled plugins from loading their source.
- Improved cleanup of process, PTY, and socket listeners.
- Optimized language provider lookups.
- Deferred command palette processing until opened.
- Improved file-tree search filtering.
- Added limits for concurrent embedded server connections.
- Improved live-server file change detection.

## Interface and Editor
- Added a custom title bar with window controls.
- Added custom window resize handles.
- Improved editor view and decoration management.
- Fixed GitHub panel loading issues.
- Improved file viewer and visual effects.
- Updated UI styling and behavior.

## Documentation
- Expanded plugin API documentation.
- Added optimization audit and research documentation.
- Added optimization handoff documentation.
- Updated README.

[View this release on GitHub →](https://github.com/TibeDev/arc-editor/releases/tag/v0.1.3)
