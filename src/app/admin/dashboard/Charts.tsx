"use client";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

export type DayPoint = { date: string; value: number };

interface Props {
  usersByDay: DayPoint[];
  digestsByDay: DayPoint[];
  costByDay: DayPoint[];
}

function Chart({ data, label, color, formatValue }: {
  data: DayPoint[];
  label: string;
  color: string;
  formatValue?: (v: number) => string;
}) {
  return (
    <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5">
      <p className="mb-4 text-sm font-medium text-gray-700">{label}</p>
      {data.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-xs text-gray-400">No data</div>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={data} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
            <Tooltip
              formatter={(v: number | undefined) => [v != null && formatValue ? formatValue(v) : (v ?? 0), label]}
              contentStyle={{ fontSize: 12, borderRadius: 6, border: "1px solid #e5e7eb" }}
            />
            <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function Charts({ usersByDay, digestsByDay, costByDay }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Chart
        data={usersByDay}
        label="New users per day"
        color="#6366f1"
      />
      <Chart
        data={digestsByDay}
        label="Digests per day"
        color="#8b5cf6"
      />
      <Chart
        data={costByDay}
        label="API cost per day (USD)"
        color="#a78bfa"
        formatValue={(v) => `$${v.toFixed(4)}`}
      />
    </div>
  );
}
