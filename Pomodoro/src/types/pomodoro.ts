export type TimerMode = "focus" | "shortBreak" | "longBreak";

export type TimerStatus = "idle" | "running" | "paused";

export type AmbientProfile = "white" | "rain" | "cafe";

export type PomodoroSettings = {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  autoStartNext: boolean;
  soundAlerts: boolean;
  ambientSound: boolean;
  ambientVolume: number;
  ambientProfile: AmbientProfile;
};

export type CompletionEvent = {
  mode: TimerMode;
  seconds: number;
};

export type DailyStat = {
  focusedMinutes: number;
  completedPomodoros: number;
};

export type DailyStatsRecord = Record<string, DailyStat>;

export type ChartPoint = {
  dateKey: string;
  label: string;
  focusedMinutes: number;
  completedPomodoros: number;
};

export type HeatmapCell = {
  isPadding: boolean;
  dateKey: string;
  dayOfMonth: number;
  focusedMinutes: number;
  completedPomodoros: number;
  intensity: number;
  isToday: boolean;
};

export type MonthlyHeatmapData = {
  monthLabel: string;
  cells: HeatmapCell[];
};