"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, HardDrive } from "lucide-react";
import { adapterTypeIcon } from "@/components/adapter/connection-type-icon";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead } from "@/components/ui/confirm-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DateDisplay } from "@/components/utils/date-display";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { cn, formatBytes } from "@/lib/utils";
import { RelativeTime } from "./relative-time";
import { StorageHistoryChart } from "./storage-history-chart";
import { plotPoints, signedBytes } from "./storage-history-data";
import { useStorageHistory } from "./use-storage-history";

const localizedRanges = localized((t) => [
    { days: 7, label: "7d", name: t("widgets.7Days") },
    { days: 30, label: "30d", name: t("widgets.30Days") },
    { days: 90, label: "90d", name: t("widgets.90Days") },
    { days: 365, label: "1y", name: "year" },
] as const);
type RangeDays = (ReturnType<typeof localizedRanges>)[number]["days"];

const DAY_MS = 24 * 60 * 60 * 1000;

interface StorageHistoryModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    configId: string;
    adapterName: string;
    /** The kind of destination, for the icon beside the name. */
    adapterId?: string;
}

/** One number of the strip above the chart. */
function Stat({ label, value, unit }: { label: string; value: string; unit?: React.ReactNode }) {
    return (
        <div className="min-w-0 bg-card px-4 py-2.5">
            <div className="truncate text-xs text-muted-foreground">{label}</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="truncate text-lg font-semibold tabular-nums">{value}</span>
                {unit && <span className="truncate text-xs text-muted-foreground">{unit}</span>}
            </div>
        </div>
    );
}

function Message({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn("flex size-full items-center justify-center px-6 text-center text-sm text-muted-foreground", className)}>
            {children}
        </div>
    );
}

/** Size and backup count of one destination over time, opened from the dashboard and the destinations page. */
export function StorageHistoryModal({ open, onOpenChange, configId, adapterName, adapterId }: StorageHistoryModalProps) {
    const t = useTranslations();
    const [range, setRange] = useState<RangeDays>(30);
    const current = useStorageHistory(configId, open);
    const { formatDate } = useDateFormatter();

    const dayKey = useCallback((at: number) => formatDate(new Date(at), "yyyy-MM-dd"), [formatDate]);
    const history = current && "entries" in current ? current : null;
    const since = history ? history.loadedAt - range * DAY_MS : 0;
    const { points, daily } = useMemo(
        () => (history ? plotPoints(history.entries, since, dayKey) : { points: [], daily: false }),
        [history, since, dayKey]
    );

    const rangeName = localizedRanges(t).find((option) => option.days === range)!.name;
    const latest = history && history.entries.length > 0 ? history.entries[history.entries.length - 1] : null;
    const [value, unit] = latest ? formatBytes(latest.size).split(" ") : ["", ""];
    // Only days with a measurement carry a size, the empty ones in between hold the row open.
    const measured = points.filter((point) => point.size !== null);
    const first = measured[0];
    const change = measured.length > 1 ? measured[measured.length - 1].size! - first.size! : null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-2xl")}>
                <DialogHead tone="neutral" icon={adapterId ? adapterTypeIcon(adapterId) : HardDrive}>
                    <DialogTitle className="text-base">{adapterName}</DialogTitle>
                    <DialogDescription className="text-xs">
                        {t("common.storageHistory")}
                        {latest && <> {t("widgets.lastScanned")} <RelativeTime date={latest.date} /></>}
                    </DialogDescription>
                </DialogHead>

                <div className="grid min-w-0 gap-4 px-5 py-4">
                    {latest ? (
                        // The middle cell takes the width its text needs, the other two share what is
                        // left in equal halves and give way when the change is a long one.
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] gap-px overflow-hidden rounded-xl border bg-border">
                            <Stat label={t("common.stored")} value={value} unit={unit} />
                            <Stat
                                label={t("widgets.changeIn", { rangeName })}
                                value={change === null ? "-" : change === 0 ? t("common.noChange") : signedBytes(change)}
                                unit={change ? <>{t("common.since")} <DateDisplay date={new Date(first.at)} format="P" /></> : undefined}
                            />
                            <Stat label={t("nav.backups")} value={latest.count.toLocaleString()} unit={t.unit(latest.count, "file", "files")} />
                        </div>
                    ) : (
                        <Skeleton className="h-16 w-full rounded-xl" />
                    )}

                    <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-xs text-muted-foreground">{t("widgets.sizePerDayLast")} {rangeName}</span>
                        <Tabs value={String(range)} onValueChange={(next) => setRange(Number(next) as RangeDays)}>
                            <TabsList className="h-8">
                                {localizedRanges(t).map((option) => (
                                    <TabsTrigger key={option.days} value={String(option.days)} className="px-2.5 text-xs">
                                        {option.label}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </Tabs>
                    </div>

                    <div className="h-56 sm:h-64">
                        {!current ? (
                            <Skeleton className="size-full" />
                        ) : !history ? (
                            <Message className="text-destructive">{"error" in current ? current.error : null}</Message>
                        ) : !latest ? (
                            <Message>{t("widgets.noMeasurementsYetTheSizeIs")}</Message>
                        ) : points.length < 2 ? (
                            <Message>{points.length === 0 ? t("widgets.noMeasurements") : t("widgets.onlyOneMeasurement")} {t("widgets.inTheLast")} {rangeName}.</Message>
                        ) : (
                            <StorageHistoryChart points={points} daily={daily} dayKey={dayKey} />
                        )}
                    </div>
                </div>

                <div className={cn(DIALOG_FOOTER, "flex flex-wrap items-center justify-end gap-2")}>
                    <span className="mr-auto text-xs text-muted-foreground">{t("widgets.measuredWithEveryStorageRefreshHourly")}</span>
                    <Button variant="ghost" size="sm" asChild>
                        <Link href={`/dashboard/backups?tab=destinations&destination=${encodeURIComponent(configId)}`}>
                            {t("widgets.openInBackups")}
                            <ArrowRight />
                        </Link>
                    </Button>
                    <DialogClose asChild>
                        <Button variant="outline" size="sm">{t("common.close")}</Button>
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}
