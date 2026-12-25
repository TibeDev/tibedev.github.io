---
date: 2026-12-13
title: "Skill Day v0.2.0"
release: true
---

## New features

- Sequential, date-free plans: finish one lesson option to unlock the next immediately. Complete several lessons in one day if you want.
- Milestone projects every seventh lesson, with no lesson time limit.
- Saved skills library with a dedicated Skills tab. Reuse and edit skills across plans.
- Guided first-run flow: name, choose create or import, complete the survey, review, then generate the plan.
- Plan creation with 1–31 lessons, 1–5 options per lesson, a minutes-per-lesson range, and Focus or Mix skill order.
- Import an existing plan from the clipboard. Legacy plans keep their order and completed tasks.
- Edit the current plan with its existing lesson count, options, and skills prefilled.

## Improvements

- Lesson options share one skill and topic, and differ by activity instead of difficulty.
- Cleaner mobile UI: sticky add-skill, prompt auto-scroll and focus, and a `Copied` button state.
- Legacy exam tasks display as `Self-check`.
- Progress shows XP, level, and cumulative `Lessons done`.

## Breaking changes

- Plans no longer use calendar dates. Skipping a day does not lose the current lesson, and there are no missed or expired tasks.
- App blocking, screen-time limits, deadlines, and calendar streaks are removed.
- Existing plans are migrated to ordered lessons. Dates are ignored, task order and completed task IDs are kept.

## Maintenance

- Added an unsigned iOS IPA build to the release workflow. The iOS asset is not available in v0.2.0 because the workflow expected an Xcode workspace instead of the Capacitor 9 Swift Package Manager project.

**Full Changelog**: https://github.com/TibeDev/skill-day-app/compare/v0.1.1...v0.2.0

[View this release on GitHub →](https://github.com/TibeDev/skill-day-app/releases/tag/v0.2.0)
