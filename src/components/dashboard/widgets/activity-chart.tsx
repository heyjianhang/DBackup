"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { Bar, BarChart, XAxis } from "recharts";
import { CHART_TOOLTIP, ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { ActivityDataPoint } from "@/services/dashboard-service";

type SeriesKey = "completed" | "cancelled" | "partial" | "failed" | "pending" | "running";

/** Bottom to top, so failures and live runs sit on top of each day's bar. */
const localizedSeries = localized<{ key: SeriesKey; label: string; color: string }[]>((t) => [
    { key: "completed", label: t("common.completed"), color: "var(--success)" },
    { key: "cancelled", label: t("run.cancelled"), color: "var(--muted-foreground)" },
    { key: "partial", label: t("run.partial"), color: "var(--warning)" },
    { key: "failed", label: t("run.failed"), color: "var(--destructive)" },
    { key: "pending", label: t("run.queued"), color: "color-mix(in oklab, var(--info) 45%, transparent)" },
    { key: "running", label: t("run.running"), color: "var(--info)" },
]);

const localizedChartConfig = localized((t) => Object.fromEntries(
    localizedSeries(t).map((series) => [series.key, { label: series.label, color: series.color }])
) satisfies ChartConfig);

/** The series that occur in the data, for the legend. */
export function activeSeries(data: ActivityDataPoint[], t = english) {
    return localizedSeries(t).filter((series) => data.some((day) => day[series.key] > 0));
}

export function ActivityLegend({ data }: { data: ActivityDataPoint[] }) {
    const t = useTranslations();
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {activeSeries(data, t).map((series) => (
                <span key={series.key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="size-2 rounded-[2px]" style={{ background: series.color }} aria-hidden="true" />
                    {series.label}
                </span>
            ))}
        </div>
    );
}

/** Runs per day as stacked bars, with gaps between the segments. */
export function ActivityChart({ data }: { data: ActivityDataPoint[] }) {
    const t = useTranslations();
    // Thinner bars over longer ranges need smaller corners and gaps, or the gaps swallow the bars.
    const dense = data.length > 30;

    if (activeSeries(data, t).length === 0) {
        return (
            <div className="flex h-44 items-center justify-center text-sm text-muted-foreground md:h-52">
                {t("widgets.noRecentRuns", { days: data.length })}
            </div>
        );
    }

    return (
        <ChartContainer config={localizedChartConfig(t)} className="aspect-auto h-44 w-full md:h-52">
            <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="16%" accessibilityLayer>
                <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={28}
                    interval="preserveStartEnd"
                    fontSize={11}
                    className="tabular-nums"
                />
                <ChartTooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                    content={({ active, label, payload }) => {
                        const runs = payload?.filter((item) => Number(item.value) > 0) ?? [];
                        // A day without runs still names its date, rather than showing nothing at all.
                        if (active && payload?.length && runs.length === 0) {
                            return (
                                <div className={CHART_TOOLTIP}>
                                    <span className="font-medium">{label}</span>
                                    <span className="text-muted-foreground">{t("widgets.noRuns")}</span>
                                </div>
                            );
                        }
                        return <ChartTooltipContent active={active} label={label} payload={runs} />;
                    }}
                />
                {localizedSeries(t).map((series) => (
                    <Bar
                        key={series.key}
                        dataKey={series.key}
                        stackId="runs"
                        fill={`var(--color-${series.key})`}
                        radius={dense ? 1 : 3}
                        stroke="var(--card)"
                        strokeWidth={dense ? 1 : 2}
                    />
                ))}
            </BarChart>
        </ChartContainer>
    );
}
