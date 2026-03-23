import { DailyStatsRecord, PomodoroSettings } from "@/types/pomodoro";

const SETTINGS_KEY = "pomodoro.settings.v1";
const STATS_KEY = "pomodoro.stats.v1";

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

  function isAmbientProfile(value: unknown): value is PomodoroSettings["ambientProfile"] {
    return value === "white" || value === "rain" || value === "cafe";
  }

export function loadSettings(defaults: PomodoroSettings): PomodoroSettings {
  if (typeof window === "undefined") {
    return defaults;
  }

  const parsed = safeParse<Partial<PomodoroSettings>>(
    window.localStorage.getItem(SETTINGS_KEY),
    {},
  );

  return {
    focusMinutes: Number.isFinite(parsed.focusMinutes)
      ? Math.max(1, Number(parsed.focusMinutes))
      : defaults.focusMinutes,
    shortBreakMinutes: Number.isFinite(parsed.shortBreakMinutes)
      ? Math.max(1, Number(parsed.shortBreakMinutes))
      : defaults.shortBreakMinutes,
    longBreakMinutes: Number.isFinite(parsed.longBreakMinutes)
      ? Math.max(1, Number(parsed.longBreakMinutes))
      : defaults.longBreakMinutes,
    autoStartNext:
      typeof parsed.autoStartNext === "boolean" ? parsed.autoStartNext : defaults.autoStartNext,
    soundAlerts: typeof parsed.soundAlerts === "boolean" ? parsed.soundAlerts : defaults.soundAlerts,
    ambientSound: typeof parsed.ambientSound === "boolean" ? parsed.ambientSound : defaults.ambientSound,
    ambientVolume: Number.isFinite(parsed.ambientVolume)
      ? Math.max(0, Math.min(100, Number(parsed.ambientVolume)))
      : defaults.ambientVolume,
    ambientProfile: isAmbientProfile(parsed.ambientProfile)
      ? parsed.ambientProfile
      : defaults.ambientProfile,
  };
}

export function saveSettings(settings: PomodoroSettings): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadDailyStats(): DailyStatsRecord {
  if (typeof window === "undefined") {
    return {};
  }

  return safeParse<DailyStatsRecord>(window.localStorage.getItem(STATS_KEY), {});
}

export function saveDailyStats(stats: DailyStatsRecord): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export function clearPomodoroStorage(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(SETTINGS_KEY);
  window.localStorage.removeItem(STATS_KEY);
}