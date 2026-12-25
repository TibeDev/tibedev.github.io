---
date: 2026-12-13
title: "Skill Day v0.2.1"
release: true
---

Patch release focused on release automation and documentation. No app behavior changed.

## Improvements

- Fixed the iOS release build for Capacitor 9's Swift Package Manager layout. Releases now attach an unsigned IPA again.
- Refreshed the README and screenshots for the current self-paced lesson flow.

## Documentation

- Added a known limitation about CI debug signing: a GitHub Actions APK cannot update over a locally built debug install without uninstalling and losing app data.

**Full Changelog**: https://github.com/TibeDev/skill-day-app/compare/v0.2.0...v0.2.1

[View this release on GitHub →](https://github.com/TibeDev/skill-day-app/releases/tag/v0.2.1)
