---
date: 2026-11-29
title: "Arc v0.1.4"
release: true
---

Arc 0.1.4 is a large feature release. It adds the Agents workspace, remote development, the plugin marketplace, and a rewritten terminal, alongside editor, theme, and reliability improvements.

## New features

- **Agents workspace:** chat with AI coding agents from inside Arc. Supported providers are OpenCode, Codex, Claude, Cursor, Grok, Antigravity, Muse Code, and Pi. Includes saved projects and chats, permission modes, approvals, questions, attachments, branch selection, context handoff, and Git worktrees for later chats.
- **Remote development:** serve a browser UI from the running Arc process. Includes an access link and QR code, read-only workspace files, the full Agents workspace, optional Tailscale links, HTTPS proxy support, and bearer-token/CORS auth for native apps.
- **Plugin marketplace:** browse and install community plugins, import plugins from ZIP archives, install marketplace themes, and filter plugins by tags.
- **Build wizard:** create a plugin or theme brief and launch a local AI agent or export a prompt for another AI.
- **Web preview:** preview dev servers or workspace files in a tab, with fallback to the external browser when framing is blocked.
- **Image viewer:** preview images with zoom and pan.
- **New terminal:** replaced xterm with rioterm, including improved transparency and AppImage child-process handling.
- **Appearance:** new app themes, per-theme fonts, an app background image, and editor toolbar reordering.
- **Updates:** signed auto-updates with Stable and Beta channels.

## Improvements

- Redesigned the Agents sidebar and composer, added response copy, transcript auto-scroll, context-usage display, and context handoff when switching providers.
- Added nested editor splits, tab dragging, contextual zoom, panel switching, and floating panes.
- Reworked Settings as a centered modal with a sub-navigation layout.
- Added plugin search, unified installed/marketplace views, and plugin theme support.
- Added commit descriptions to the GitHub panel and improved notification behavior.
- Improved file creation with inline inputs and context-menu actions.

## Bug fixes

- Fixed theme application across the app shell and panels.
- Fixed a GitHub panel freeze.
- Hardened plugin and Git path handling.
- Protected unsaved edits from being lost.
- Kept files saveable when Prettier formatting fails.
- Fixed terminal transparency in glass mode and stripped AppImage mount environment variables from child processes.
- Fixed a live-server reload loop caused by open events.
- Closed data-loss, leak, concurrency, remote, and storage gaps found in the audit.

## Security

- Added remote session-token authentication, bearer-token and CORS handling for native apps, and stricter remote and workspace access handling.
- Hardened plugin, Git, and remote-development paths against unintended file access.

## Breaking changes and migration

- The built-in live-server plugin was removed. Use the web preview panel or a project dev server instead.
- The plugin API was expanded and updated. Plugin authors should review [`PLUGIN_API.md`](https://github.com/TibeDev/arc-editor/blob/main/PLUGIN_API.md).
- Agents providers require each provider's own CLI login. Some providers use `npx` fallbacks that also require Node.

## Maintenance

- Added `RELEASE_GUIDE.md`, refreshed project documentation, added remote-build configuration, and expanded Rust tests.

## Upgrade

Choose **Settings → Updates** and select the Stable channel. Installed AppImages update in place and restart automatically.

**Full changelog:** https://github.com/TibeDev/arc-editor/compare/v0.1.3...v0.1.4

[View this release on GitHub →](https://github.com/TibeDev/arc-editor/releases/tag/v0.1.4)
