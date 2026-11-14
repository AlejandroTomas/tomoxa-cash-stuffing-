"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMinor } from "../../domain/money";
import { shortMonthLabel, type MonthTotals } from "../../domain/reports";

const config = {
  income: { label: "Ingresos", color: "var(--chart-2)" },
  expense: { label: "Gastos", color: "var(--primary)" },
} satisfies ChartConfig;

const compact = new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 });

/** Ingresos contra gastos por mes (barras agrupadas). */
export function MonthlyChart({ months, className }: { months: readonly MonthTotals[]; className?: string }) {
  const data = months.map((month) => ({ month: shortMonthLabel(month.month), income: month.incomeMinor / 100, expense: month.expenseMinor / 100 }));
  return (
    <ChartContainer config={config} className={className ?? "aspect-auto h-56 w-full"}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} strokeOpacity={0.4} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(value: number) => `$${compact.format(value)}`} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={(value, name) => `${config[name as keyof typeof config]?.label ?? name}: ${formatMinor(Math.round(Number(value) * 100))}`} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="income" fill="var(--color-income)" radius={[6, 6, 0, 0]} maxBarSize={28} />
        <Bar dataKey="expense" fill="var(--color-expense)" radius={[6, 6, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ChartContainer>
  );
}
