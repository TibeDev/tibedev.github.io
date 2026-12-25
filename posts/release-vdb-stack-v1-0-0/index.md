---
date: 2026-12-17
title: "vdb-stack v1.0.0"
release: true
---

## Initial release

First public release of vdb-stack: agent skills and an OpenCode workflow for disciplined AI-assisted software development.

### New features

- Added Agent Skills-compatible skills: `plan`, `full-dev`, `build-and-stop`, `bug-triage`, `ship`, `finish-branch`, `github-release`, `ui-check`, and `vdb-stack-setup`.
- Added the OpenCode workflow with `AGENTS.md`, `WORKFLOW.md`, `cavecrew` agents, the safety-guard plugin, and the default caveman mode.
- Added installation guides and setup scripts for installing the skills and the complete OpenCode workflow.

### Improvements

- Added task-size routing, explicit verification, and review gates.
- Added setup and verification for companion skills, including optional `unslop` and `better-interface` UI skills.
- Documented the manual stable release process in `RELEASE_GUIDE.md`.

### Removals

- Removed `ui-design` and `impeccable` from the repository and setup script. `vdb-stack-setup` no longer installs or verifies them.

### Upgrade notes

- If you installed an earlier local copy, remove any existing `ui-design` or `impeccable` symlinks and re-run `vdb-stack-setup`.

[View this release on GitHub →](https://github.com/TibeDev/vdb-stack/releases/tag/v1.0.0)
