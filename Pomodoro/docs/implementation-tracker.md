# Pomodoro Implementation Tracker

Last updated: 2026-03-23

## Overall Roadmap

- [x] Phase 1: Core MVP (timer, adjustable durations, notifications, 7-day chart)
- [x] Phase 2: Workflow polish and data portability
- [x] Phase 3: Optional advanced improvements

## Phase 2 Scope

- [x] Auto-start next session toggle
- [x] Sound alert fallback when desktop notifications are blocked
- [x] Export stats/settings as JSON backup
- [x] Import stats/settings JSON backup
- [x] Validate with lint and production build

## Phase 2 Notes

- Keep long break trigger fixed at every 4 completed pomodoros.
- Keep persistence local-only for fast shipping.
- Maintain backward compatibility for existing local storage data.

## Resume Here

- Main app logic and UI: `src/app/page.tsx`
- Chart component: `src/components/ProductivityChart.tsx`
- Storage helpers: `src/lib/storage.ts`
- Notification helpers: `src/lib/notifications.ts`
- Sound helper: `src/lib/sound.ts`
- Shared types: `src/types/pomodoro.ts`

## Next Candidate Steps (Phase 3)

- [x] Add optional white noise / ambient sounds
- [x] Add keyboard shortcuts for start/pause/reset/skip
- [x] Add monthly heatmap view in addition to 7-day trend

## Phase 3 Notes

- Ambient sound runs during focus sessions when enabled.
- Keyboard shortcuts: Space (start/pause), R (reset), S (skip).
- Added current-month heatmap with intensity based on focused minutes.

## Phase 3.5 Polish

- [x] Added shortcut hint badges on timer control buttons.
- [x] Added month navigation controls (Prev/Next) to heatmap.
- [x] Added ambient profile selector (White Noise, Rain, Cafe).
- [x] Persisted ambient profile in settings and import/export path.
- [x] Re-validated with lint and production build.

## Release Prep

- [x] Added quick-start onboarding tooltip with dismiss action.
- [x] Added Reset All Data action with browser confirmation.
- [x] Replaced default README with project-specific docs.
