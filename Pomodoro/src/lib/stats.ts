import { ChartPoint, DailyStatsRecord, HeatmapCell, MonthlyHeatmapData } from "@/types/pomodoro";

export function getDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toDayLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00`);
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

export function buildLastDaysChart(
  stats: DailyStatsRecord,
  numberOfDays: number,
): ChartPoint[] {
  const points: ChartPoint[] = [];

  for (let offset = numberOfDays - 1; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const dateKey = getDateKey(date);
    const stat = stats[dateKey] ?? { focusedMinutes: 0, completedPomodoros: 0 };

    points.push({
      dateKey,
      label: toDayLabel(dateKey),
      focusedMinutes: stat.focusedMinutes,
      completedPomodoros: stat.completedPomodoros,
    });
  }

  return points;
}

export function buildCurrentMonthHeatmap(stats: DailyStatsRecord, baseDate = new Date()): MonthlyHeatmapData {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingPadding = firstDay.getDay();

  const monthLabel = firstDay.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  let maxFocusedMinutes = 0;
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = getDateKey(new Date(year, month, day));
    maxFocusedMinutes = Math.max(maxFocusedMinutes, stats[key]?.focusedMinutes ?? 0);
  }

  const cells: HeatmapCell[] = [];

  for (let index = 0; index < leadingPadding; index += 1) {
    cells.push({
      isPadding: true,
      dateKey: "",
      dayOfMonth: 0,
      focusedMinutes: 0,
      completedPomodoros: 0,
      intensity: 0,
      isToday: false,
    });
  }

  const todayKey = getDateKey();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    const dateKey = getDateKey(date);
    const stat = stats[dateKey] ?? { focusedMinutes: 0, completedPomodoros: 0 };
    const intensity =
      maxFocusedMinutes > 0 ? Math.min(1, stat.focusedMinutes / maxFocusedMinutes) : 0;

    cells.push({
      isPadding: false,
      dateKey,
      dayOfMonth: day,
      focusedMinutes: stat.focusedMinutes,
      completedPomodoros: stat.completedPomodoros,
      intensity,
      isToday: dateKey === todayKey,
    });
  }

  return {
    monthLabel,
    cells,
  };
}