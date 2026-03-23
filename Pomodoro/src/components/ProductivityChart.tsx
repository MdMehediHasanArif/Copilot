"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartPoint } from "@/types/pomodoro";

type ProductivityChartProps = {
  data: ChartPoint[];
};

export function ProductivityChart({ data }: ProductivityChartProps) {
  return (
    <section className="rounded-2xl bg-white/85 p-5 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">Last 7 Days</h2>
      <p className="mt-1 text-sm text-slate-600">
        Focused minutes and completed pomodoros day by day.
      </p>
      <div className="mt-4 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#dbe4ee" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis yAxisId="left" tickLine={false} axisLine={false} width={36} />
            <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} width={36} />
            <Tooltip />
            <Legend />
            <Bar
              yAxisId="left"
              dataKey="focusedMinutes"
              name="Focused (min)"
              fill="#0f766e"
              radius={[8, 8, 0, 0]}
            />
            <Line
              yAxisId="right"
              dataKey="completedPomodoros"
              name="Pomodoros"
              stroke="#b45309"
              strokeWidth={3}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}