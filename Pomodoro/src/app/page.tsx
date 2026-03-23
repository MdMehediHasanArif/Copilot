"use client";

import dynamic from "next/dynamic";
import { ChangeEvent, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { createAmbientNoiseController } from "@/lib/ambient";
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendDesktopNotification,
} from "@/lib/notifications";
import { playAlertTone } from "@/lib/sound";
import { buildCurrentMonthHeatmap, buildLastDaysChart, getDateKey } from "@/lib/stats";
import { clearPomodoroStorage, loadDailyStats, loadSettings, saveDailyStats, saveSettings } from "@/lib/storage";
import { AmbientProfile, CompletionEvent, DailyStatsRecord, PomodoroSettings, TimerMode, TimerStatus } from "@/types/pomodoro";

const ProductivityChart = dynamic(
  () => import("@/components/ProductivityChart").then((module) => module.ProductivityChart),
  { ssr: false },
);

const MonthlyHeatmap = dynamic(
  () => import("@/components/MonthlyHeatmap").then((module) => module.MonthlyHeatmap),
  { ssr: false },
);

const QUICK_TIPS_DISMISSED_KEY = "pomodoro.quickTips.dismissed.v1";

const DEFAULT_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  autoStartNext: false,
  soundAlerts: true,
  ambientSound: false,
  ambientVolume: 30,
  ambientProfile: "white",
};

type TimerState = {
  mode: TimerMode;
  status: TimerStatus;
  secondsLeft: number;
  totalPomodoros: number;
  dailyStats: DailyStatsRecord;
  endAtMs: number | null;
  warningSent: boolean;
  activeSessionSeconds: number | null;
  lastCompletion: CompletionEvent | null;
};

type TimerAction =
  | { type: "START" }
  | { type: "PAUSE"; nowMs: number }
  | { type: "SYNC_IDLE_SECONDS"; settings: PomodoroSettings }
  | { type: "RESET"; settings: PomodoroSettings }
  | { type: "SKIP"; settings: PomodoroSettings }
  | { type: "TICK"; nowMs: number; settings: PomodoroSettings }
  | { type: "MARK_WARNING_SENT" }
  | { type: "ACK_COMPLETION" }
  | { type: "REPLACE_DAILY_STATS"; dailyStats: DailyStatsRecord };

function secondsForMode(settings: PomodoroSettings, mode: TimerMode): number {
  if (mode === "focus") {
    return settings.focusMinutes * 60;
  }

  if (mode === "shortBreak") {
    return settings.shortBreakMinutes * 60;
  }

  return settings.longBreakMinutes * 60;
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function nextModeAfter(current: TimerMode, totalPomodoros: number): TimerMode {
  if (current === "focus") {
    return totalPomodoros % 4 === 0 ? "longBreak" : "shortBreak";
  }

  return "focus";
}

function modeTitle(mode: TimerMode): string {
  if (mode === "focus") {
    return "Focus";
  }

  if (mode === "shortBreak") {
    return "Short Break";
  }

  return "Long Break";
}

function completionMessage(mode: TimerMode): string {
  if (mode === "focus") {
    return "Focus session finished. Time for a break.";
  }

  if (mode === "shortBreak") {
    return "Short break finished. Time to focus.";
  }

  return "Long break finished. Back to focus mode.";
}

function timerReducer(state: TimerState, action: TimerAction): TimerState {
  switch (action.type) {
    case "START": {
      if (state.status === "running") {
        return state;
      }

      return {
        ...state,
        status: "running",
        endAtMs: Date.now() + state.secondsLeft * 1000,
        activeSessionSeconds: state.activeSessionSeconds ?? state.secondsLeft,
        warningSent: false,
        lastCompletion: null,
      };
    }

    case "PAUSE": {
      if (state.status !== "running" || state.endAtMs === null) {
        return state;
      }

      const secondsLeft = Math.max(0, Math.ceil((state.endAtMs - action.nowMs) / 1000));

      return {
        ...state,
        status: "paused",
        secondsLeft,
        endAtMs: null,
      };
    }

    case "SYNC_IDLE_SECONDS": {
      if (state.status !== "idle") {
        return state;
      }

      const nextSeconds = secondsForMode(action.settings, state.mode);
      if (nextSeconds === state.secondsLeft) {
        return state;
      }

      return {
        ...state,
        secondsLeft: nextSeconds,
      };
    }

    case "RESET": {
      return {
        ...state,
        status: "idle",
        endAtMs: null,
        warningSent: false,
        activeSessionSeconds: null,
        lastCompletion: null,
        secondsLeft: secondsForMode(action.settings, state.mode),
      };
    }

    case "SKIP": {
      const nextMode = nextModeAfter(state.mode, state.totalPomodoros);
      return {
        ...state,
        mode: nextMode,
        status: "idle",
        endAtMs: null,
        warningSent: false,
        activeSessionSeconds: null,
        lastCompletion: null,
        secondsLeft: secondsForMode(action.settings, nextMode),
      };
    }

    case "TICK": {
      if (state.status !== "running" || state.endAtMs === null) {
        return state;
      }

      const secondsLeft = Math.max(0, Math.ceil((state.endAtMs - action.nowMs) / 1000));

      if (secondsLeft > 0) {
        return {
          ...state,
          secondsLeft,
        };
      }

      const completedSessionSeconds = state.activeSessionSeconds ?? secondsForMode(action.settings, state.mode);
      const totalPomodoros = state.mode === "focus" ? state.totalPomodoros + 1 : state.totalPomodoros;
      const nextMode = nextModeAfter(state.mode, totalPomodoros);
      const dateKey = getDateKey(new Date(action.nowMs));
      const updatedDailyStats =
        state.mode === "focus"
          ? {
              ...state.dailyStats,
              [dateKey]: {
                focusedMinutes:
                  (state.dailyStats[dateKey]?.focusedMinutes ?? 0) + Math.round(completedSessionSeconds / 60),
                completedPomodoros: (state.dailyStats[dateKey]?.completedPomodoros ?? 0) + 1,
              },
            }
          : state.dailyStats;

      return {
        ...state,
        mode: nextMode,
        status: action.settings.autoStartNext ? "running" : "idle",
        secondsLeft: secondsForMode(action.settings, nextMode),
        totalPomodoros,
        dailyStats: updatedDailyStats,
        endAtMs: action.settings.autoStartNext ? action.nowMs + secondsForMode(action.settings, nextMode) * 1000 : null,
        warningSent: false,
        activeSessionSeconds: action.settings.autoStartNext ? secondsForMode(action.settings, nextMode) : null,
        lastCompletion: {
          mode: state.mode,
          seconds: completedSessionSeconds,
        },
      };
    }

    case "MARK_WARNING_SENT": {
      if (state.warningSent) {
        return state;
      }

      return {
        ...state,
        warningSent: true,
      };
    }

    case "ACK_COMPLETION": {
      if (state.lastCompletion === null) {
        return state;
      }

      return {
        ...state,
        lastCompletion: null,
      };
    }

    case "REPLACE_DAILY_STATS": {
      return {
        ...state,
        dailyStats: action.dailyStats,
      };
    }

    default:
      return state;
  }
}

const initialTimerState: TimerState = {
  mode: "focus",
  status: "idle",
  secondsLeft: DEFAULT_SETTINGS.focusMinutes * 60,
  totalPomodoros: 0,
  dailyStats: {},
  endAtMs: null,
  warningSent: false,
  activeSessionSeconds: null,
  lastCompletion: null,
};

function createInitialTimerState(): TimerState {
  return {
    ...initialTimerState,
    dailyStats: loadDailyStats(),
  };
}

export default function Home() {
  const [settings, setSettings] = useState<PomodoroSettings>(() => loadSettings(DEFAULT_SETTINGS));
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(() =>
    getNotificationPermission(),
  );
  const [bannerMessage, setBannerMessage] = useState<string>("");
  const [showQuickTips, setShowQuickTips] = useState<boolean>(() => {
    if (typeof window === "undefined") {
      return true;
    }

    return window.localStorage.getItem(QUICK_TIPS_DISMISSED_KEY) !== "1";
  });
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const ambientControllerRef = useRef(createAmbientNoiseController());
  const [heatmapDate, setHeatmapDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [state, dispatch] = useReducer(timerReducer, initialTimerState, createInitialTimerState);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveDailyStats(state.dailyStats);
  }, [state.dailyStats]);

  useEffect(() => {
    const ambientController = ambientControllerRef.current;
    const shouldPlayAmbient =
      settings.ambientSound && state.status === "running" && state.mode === "focus";

    if (shouldPlayAmbient) {
      void ambientController.start(settings.ambientVolume / 100, settings.ambientProfile);
    } else {
      ambientController.stop();
    }

    return () => {
      ambientController.stop();
    };
  }, [settings.ambientSound, settings.ambientVolume, settings.ambientProfile, state.status, state.mode]);

  useEffect(() => {
    ambientControllerRef.current.setVolume(settings.ambientVolume / 100);
  }, [settings.ambientVolume]);

  useEffect(() => {
    dispatch({ type: "SYNC_IDLE_SECONDS", settings });
  }, [settings]);

  useEffect(() => {
    if (state.status !== "running") {
      return;
    }

    const interval = window.setInterval(() => {
      dispatch({ type: "TICK", nowMs: Date.now(), settings });
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [state.status, settings]);

  useEffect(() => {
    if (state.status === "running" && state.secondsLeft <= 60 && state.secondsLeft > 0 && !state.warningSent) {
      const sent = sendDesktopNotification("Pomodoro", "1 minute left in this session.");
      if (!sent && settings.soundAlerts) {
        playAlertTone();
      }
      dispatch({ type: "MARK_WARNING_SENT" });
    }
  }, [state.status, state.secondsLeft, state.warningSent, settings.soundAlerts]);

  useEffect(() => {
    if (state.lastCompletion === null) {
      return;
    }

    const completion = state.lastCompletion;
    const sent = sendDesktopNotification("Pomodoro", completionMessage(completion.mode));
    if (!sent && settings.soundAlerts) {
      playAlertTone();
    }

    dispatch({ type: "ACK_COMPLETION" });
  }, [state.lastCompletion, settings.soundAlerts]);

  const chartData = useMemo(() => buildLastDaysChart(state.dailyStats, 7), [state.dailyStats]);

  const todayStats = useMemo(() => {
    const key = getDateKey();
    return state.dailyStats[key] ?? { focusedMinutes: 0, completedPomodoros: 0 };
  }, [state.dailyStats]);

  const weekTotals = useMemo(() => {
    return chartData.reduce(
      (accumulator, day) => {
        return {
          focusedMinutes: accumulator.focusedMinutes + day.focusedMinutes,
          completedPomodoros: accumulator.completedPomodoros + day.completedPomodoros,
        };
      },
      { focusedMinutes: 0, completedPomodoros: 0 },
    );
  }, [chartData]);

  const monthlyHeatmapData = useMemo(() => buildCurrentMonthHeatmap(state.dailyStats, heatmapDate), [state.dailyStats, heatmapDate]);

  const canStart = state.secondsLeft > 0 && state.status !== "running";

  function startOrResume(): void {
    dispatch({ type: "START" });
  }

  function pauseTimer(): void {
    dispatch({ type: "PAUSE", nowMs: Date.now() });
  }

  function resetTimer(): void {
    dispatch({ type: "RESET", settings });
  }

  function skipTimer(): void {
    dispatch({ type: "SKIP", settings });
  }

  function updateSetting<K extends keyof PomodoroSettings>(key: K, value: number): void {
    const nextValue = Number.isFinite(value) ? Math.max(1, Math.min(180, Math.round(value))) : 1;
    setSettings((previous) => ({
      ...previous,
      [key]: nextValue,
    }));
  }

  function updateToggle<K extends keyof PomodoroSettings>(key: K, value: boolean): void {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function updateAmbientProfile(profile: AmbientProfile): void {
    setSettings((previous) => ({
      ...previous,
      ambientProfile: profile,
    }));
  }

  function updateRange<K extends keyof PomodoroSettings>(key: K, value: number): void {
    const nextValue = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
    setSettings((previous) => ({
      ...previous,
      [key]: nextValue,
    }));
  }

  async function handleEnableNotifications(): Promise<void> {
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission === "granted") {
      setBannerMessage("Desktop notifications enabled.");
    } else if (permission === "denied") {
      setBannerMessage("Notifications denied. You can still use in-app alerts.");
    } else if (permission === "unsupported") {
      setBannerMessage("This browser does not support desktop notifications.");
    }
  }

  function handleExportData(): void {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      dailyStats: state.dailyStats,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pomodoro-backup-${getDateKey()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setBannerMessage("Backup exported successfully.");
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? "{}");
        const parsed = JSON.parse(text) as {
          settings?: Partial<PomodoroSettings>;
          dailyStats?: DailyStatsRecord;
        };

        if (parsed.settings) {
          setSettings((previous) => ({
            ...previous,
            focusMinutes:
              typeof parsed.settings?.focusMinutes === "number"
                ? Math.max(1, Math.min(180, Math.round(parsed.settings.focusMinutes)))
                : previous.focusMinutes,
            shortBreakMinutes:
              typeof parsed.settings?.shortBreakMinutes === "number"
                ? Math.max(1, Math.min(180, Math.round(parsed.settings.shortBreakMinutes)))
                : previous.shortBreakMinutes,
            longBreakMinutes:
              typeof parsed.settings?.longBreakMinutes === "number"
                ? Math.max(1, Math.min(180, Math.round(parsed.settings.longBreakMinutes)))
                : previous.longBreakMinutes,
            autoStartNext:
              typeof parsed.settings?.autoStartNext === "boolean"
                ? parsed.settings.autoStartNext
                : previous.autoStartNext,
            soundAlerts:
              typeof parsed.settings?.soundAlerts === "boolean"
                ? parsed.settings.soundAlerts
                : previous.soundAlerts,
            ambientSound:
              typeof parsed.settings?.ambientSound === "boolean"
                ? parsed.settings.ambientSound
                : previous.ambientSound,
            ambientVolume:
              typeof parsed.settings?.ambientVolume === "number"
                ? Math.max(0, Math.min(100, Math.round(parsed.settings.ambientVolume)))
                : previous.ambientVolume,
            ambientProfile:
              parsed.settings?.ambientProfile === "white" ||
              parsed.settings?.ambientProfile === "rain" ||
              parsed.settings?.ambientProfile === "cafe"
                ? parsed.settings.ambientProfile
                : previous.ambientProfile,
          }));
        }

        if (parsed.dailyStats && typeof parsed.dailyStats === "object") {
          dispatch({ type: "REPLACE_DAILY_STATS", dailyStats: parsed.dailyStats });
        }

        setBannerMessage("Backup imported successfully.");
      } catch {
        setBannerMessage("Import failed. Please use a valid backup JSON file.");
      } finally {
        if (importInputRef.current) {
          importInputRef.current.value = "";
        }
      }
    };

    reader.readAsText(file);
  }

  function dismissQuickTips(): void {
    setShowQuickTips(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(QUICK_TIPS_DISMISSED_KEY, "1");
    }
  }

  function handleResetAllData(): void {
    const confirmed = window.confirm(
      "This will remove all saved settings, stats, and tips preference on this browser. Continue?",
    );

    if (!confirmed) {
      return;
    }

    clearPomodoroStorage();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(QUICK_TIPS_DISMISSED_KEY);
      window.location.reload();
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (isTypingTarget || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (event.code === "Space") {
        event.preventDefault();
        if (state.status === "running") {
          dispatch({ type: "PAUSE", nowMs: Date.now() });
        } else {
          dispatch({ type: "START" });
        }
        return;
      }

      if (key === "r") {
        dispatch({ type: "RESET", settings });
      }

      if (key === "s") {
        dispatch({ type: "SKIP", settings });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state.status, settings]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="rounded-2xl bg-white/80 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Pomodoro Focus Tracker</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-700 sm:text-base">
          Adjustable focus and break sessions, desktop notifications, and a 7-day productivity chart.
        </p>
      </header>

      {showQuickTips ? (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/85 p-4 text-sm text-teal-900 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold">Quick Start Tips</p>
              <p className="mt-1">
                Use Space to start/pause, R to reset, and S to skip. Enable desktop notifications, then toggle ambient
                sound for deep-focus sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissQuickTips}
              className="rounded-md border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
            >
              Hide tips
            </button>
          </div>
        </section>
      ) : null}

      {bannerMessage ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {bannerMessage}
        </div>
      ) : null}

      <main className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium uppercase tracking-wide text-teal-700">Current Session</p>
              <h2 className="text-2xl font-semibold text-slate-900">{modeTitle(state.mode)}</h2>
            </div>
            <p className="rounded-full bg-teal-100 px-3 py-1 text-sm font-medium text-teal-800">
              Total completed: {state.totalPomodoros}
            </p>
          </div>

          <p className="mt-6 text-center text-6xl font-semibold tabular-nums text-slate-900 sm:text-7xl">
            {formatClock(state.secondsLeft)}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={startOrResume}
              disabled={!canStart}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {state.status === "paused" ? "Resume" : "Start"} <span className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-xs">Space</span>
            </button>
            <button
              type="button"
              onClick={pauseTimer}
              disabled={state.status !== "running"}
              className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Pause <span className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-xs">Space</span>
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-300"
            >
              Reset <span className="ml-1 rounded bg-slate-300 px-1.5 py-0.5 text-xs">R</span>
            </button>
            <button
              type="button"
              onClick={skipTimer}
              className="rounded-lg bg-amber-200 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-300"
            >
              Skip <span className="ml-1 rounded bg-amber-300 px-1.5 py-0.5 text-xs">S</span>
            </button>
          </div>

          <div className="mt-6 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
            <label className="text-sm text-slate-700">
              Focus (min)
              <input
                type="number"
                min={1}
                max={180}
                value={settings.focusMinutes}
                onChange={(event) => updateSetting("focusMinutes", Number(event.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-slate-900"
              />
            </label>
            <label className="text-sm text-slate-700">
              Short Break (min)
              <input
                type="number"
                min={1}
                max={180}
                value={settings.shortBreakMinutes}
                onChange={(event) => updateSetting("shortBreakMinutes", Number(event.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-slate-900"
              />
            </label>
            <label className="text-sm text-slate-700">
              Long Break (min)
              <input
                type="number"
                min={1}
                max={180}
                value={settings.longBreakMinutes}
                onChange={(event) => updateSetting("longBreakMinutes", Number(event.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-slate-900"
              />
            </label>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
            <p className="text-sm text-slate-700">
              Desktop notifications: <span className="font-semibold capitalize">{notificationPermission}</span>
            </p>
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              Enable
            </button>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={settings.autoStartNext}
                onChange={(event) => updateToggle("autoStartNext", event.target.checked)}
                className="h-4 w-4"
              />
              Auto-start next session
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={settings.soundAlerts}
                onChange={(event) => updateToggle("soundAlerts", event.target.checked)}
                className="h-4 w-4"
              />
              Sound fallback alerts
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={settings.ambientSound}
                onChange={(event) => updateToggle("ambientSound", event.target.checked)}
                className="h-4 w-4"
              />
              Ambient focus sound
            </label>
            <label className="text-sm text-slate-700">
              Ambient volume ({settings.ambientVolume}%)
              <input
                type="range"
                min={0}
                max={100}
                value={settings.ambientVolume}
                onChange={(event) => updateRange("ambientVolume", Number(event.target.value))}
                className="mt-1 w-full"
              />
            </label>
            <label className="text-sm text-slate-700">
              Ambient profile
              <select
                value={settings.ambientProfile}
                onChange={(event) => updateAmbientProfile(event.target.value as AmbientProfile)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-slate-900"
              >
                <option value="white">White Noise</option>
                <option value="rain">Rain</option>
                <option value="cafe">Cafe</option>
              </select>
            </label>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Keyboard: Space start/pause, R reset, S skip. Shortcuts are disabled while typing in inputs.
          </p>
        </section>

        <section className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur">
              <p className="text-sm text-slate-600">Today focused</p>
              <p className="mt-1 text-3xl font-semibold text-slate-900">{todayStats.focusedMinutes} min</p>
            </div>
            <div className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur">
              <p className="text-sm text-slate-600">Today pomodoros</p>
              <p className="mt-1 text-3xl font-semibold text-slate-900">{todayStats.completedPomodoros}</p>
            </div>
            <div className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur">
              <p className="text-sm text-slate-600">This week focused</p>
              <p className="mt-1 text-3xl font-semibold text-slate-900">{weekTotals.focusedMinutes} min</p>
            </div>
            <div className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur">
              <p className="text-sm text-slate-600">This week pomodoros</p>
              <p className="mt-1 text-3xl font-semibold text-slate-900">{weekTotals.completedPomodoros}</p>
            </div>
          </div>
        </section>
      </main>

      <section className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Backup & Restore</h2>
            <p className="mt-1 text-sm text-slate-600">Export or import your settings and daily stats as JSON.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportData}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              Import JSON
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleResetAllData}
              className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
            >
              Reset All Data
            </button>
          </div>
        </div>
      </section>

      <ProductivityChart data={chartData} />
      <MonthlyHeatmap
        data={monthlyHeatmapData}
        onPreviousMonth={() =>
          setHeatmapDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
        }
        onNextMonth={() =>
          setHeatmapDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
        }
      />
    </div>
  );
}
