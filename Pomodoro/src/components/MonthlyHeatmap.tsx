"use client";

import { MonthlyHeatmapData } from "@/types/pomodoro";

type MonthlyHeatmapProps = {
  data: MonthlyHeatmapData;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function intensityClass(intensity: number): string {
  if (intensity <= 0) {
    return "bg-slate-100";
  }

  if (intensity < 0.25) {
    return "bg-teal-100";
  }

  if (intensity < 0.5) {
    return "bg-teal-200";
  }

  if (intensity < 0.75) {
    return "bg-teal-400";
  }

  return "bg-teal-600";
}

export function MonthlyHeatmap({ data, onPreviousMonth, onNextMonth }: MonthlyHeatmapProps) {
  return (
    <section className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Monthly Heatmap</h2>
          <p className="mt-1 text-sm text-slate-600">{data.monthLabel} focused minutes by day.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPreviousMonth}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Next
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2 text-xs text-slate-500">
        {WEEKDAY_LABELS.map((weekday) => (
          <div key={weekday} className="text-center font-medium">
            {weekday}
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-2">
        {data.cells.map((cell, index) => {
          if (cell.isPadding) {
            return <div key={`padding-${index}`} className="h-10 rounded-md bg-transparent" />;
          }

          return (
            <div
              key={cell.dateKey}
              title={`${cell.dateKey}: ${cell.focusedMinutes} min, ${cell.completedPomodoros} pomodoros`}
              className={`flex h-10 items-center justify-center rounded-md text-xs font-semibold text-slate-800 transition hover:ring-2 hover:ring-teal-500 ${intensityClass(cell.intensity)} ${cell.isToday ? "ring-2 ring-amber-400" : ""}`}
            >
              {cell.dayOfMonth}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        <span>Less</span>
        <span className="h-3 w-3 rounded-sm bg-slate-100" />
        <span className="h-3 w-3 rounded-sm bg-teal-100" />
        <span className="h-3 w-3 rounded-sm bg-teal-200" />
        <span className="h-3 w-3 rounded-sm bg-teal-400" />
        <span className="h-3 w-3 rounded-sm bg-teal-600" />
        <span>More</span>
      </div>
    </section>
  );
}
