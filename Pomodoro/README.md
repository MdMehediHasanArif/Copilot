# Pomodoro Focus Tracker

Fast, local-first Pomodoro timer built with Next.js.

## Features

- Adjustable focus, short break, and long break durations
- Long break trigger after every 4 completed focus sessions
- Desktop notifications on session completion and 1-minute warning
- Sound alert fallback when notifications are blocked
- Optional ambient focus sound with profiles: White Noise, Rain, Cafe
- Keyboard shortcuts: Space (start/pause), R (reset), S (skip)
- Daily stats tracking (focused minutes + completed pomodoros)
- 7-day chart plus navigable monthly heatmap
- JSON export/import for settings and stats backup
- Reset all local data with confirmation

## Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS
- Recharts

## Local Development

1. Install dependencies:

```bash
npm install
```

2. Run the dev server:

```bash
npm run dev
```

3. Open:

```text
http://localhost:3000
```

## Build and Quality Checks

Run lint:

```bash
npm run lint
```

Create production build:

```bash
npm run build
```

Start production server locally:

```bash
npm run start
```

## Data and Privacy

- All app data is stored in browser localStorage.
- No backend or account system is used in this version.
- Data can be moved between devices via JSON export/import.

## Main Paths

- App page: `src/app/page.tsx`
- 7-day chart: `src/components/ProductivityChart.tsx`
- Monthly heatmap: `src/components/MonthlyHeatmap.tsx`
- Timer/data types: `src/types/pomodoro.ts`
- Storage helpers: `src/lib/storage.ts`
- Stats utilities: `src/lib/stats.ts`
- Notification helpers: `src/lib/notifications.ts`
- Ambient audio helpers: `src/lib/ambient.ts`
- Release tracker: `docs/implementation-tracker.md`

## Roadmap Notes

Planned next enhancements can be tracked in `docs/implementation-tracker.md`.
