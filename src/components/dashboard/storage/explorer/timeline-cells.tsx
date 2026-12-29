"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo } from "react";
import { fromZonedTime } from "date-fns-tz";
import { Lock, Scissors, Unlink, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipHead, TooltipTrigger } from "@/components/ui/tooltip";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { cn } from "@/lib/utils";
import type { ExplorerDestination, ExplorerJob } from "@/services/storage/explorer-types";
import { failedCheck, hasMissing } from "./backup-filters";
import { count } from "./explorer-format";
import type { CellKind, DayKey, DayTotal, TimelineCell, TimelineSpan } from "./timeline-model";

/** The days and times of the timeline in the formats and the time zone of the signed in user. */
export function useTimelineFormat() {
    const { formatDate, timezone } = useDateFormatter();
    return useMemo(() => {
        // The middle of the day, so the date is the same wherever the day is read.
        const noon = (day: DayKey) => fromZonedTime(`${day}T12:00:00`, timezone);
        return {
            dayOf: (iso: string): DayKey => formatDate(iso, "yyyy-MM-dd"),
            date: (day: DayKey) => `${formatDate(noon(day), "EEE")}, ${formatDate(noon(day), "P")}`,
            long: (day: DayKey) => `${formatDate(noon(day), "EEEE")}, ${formatDate(noon(day), "P")}`,
            short: (day: DayKey) => formatDate(noon(day), "MMM d"),
            dateOf: (iso: string) => formatDate(iso, "P"),
            time: (iso: string) => formatDate(iso, "p"),
        };
    }, [formatDate, timezone]);
}

export type TimelineFormat = ReturnType<typeof useTimelineFormat>;

const KINDS: Record<CellKind, string> = {
    none: "",
    ok: "bg-foreground/55 text-card",
    full: "bg-foreground/85 text-card",
    incremental: "border-2 border-foreground/55",
    locked: "bg-foreground/55 text-card",
    missing: "border-2 border-warning bg-warning/20 text-warning",
    failed: "bg-destructive text-destructive-foreground",
    missed: "border-2 border-dashed border-destructive bg-destructive/10 text-destructive",
    planned: "border-[1.5px] border-dashed border-foreground/45 text-muted-foreground",
};

function mark(cell: TimelineCell): React.ReactNode {
    const many = cell.runs.length > 1 ? cell.runs.length : null;
    switch (cell.kind) {
        case "none":
            return <span className="size-1 rounded-full bg-foreground/20" />;
        case "full":
            return "F";
        case "locked":
            return <Lock className="size-3" aria-hidden="true" />;
        case "missed":
            return <X className="size-3" strokeWidth={3} aria-hidden="true" />;
        case "planned":
            return cell.planned.some((run) => run.full) ? "F" : cell.planned.length > 1 ? cell.planned.length : null;
        default:
            return many;
    }
}

/** What a cell tells on hover: the state first, tinted like every tooltip that tells one, then the facts. */
function CellTip({ cell, job, destinations, format, at }: {
    cell: TimelineCell;
    job: ExplorerJob;
    destinations: Map<string, ExplorerDestination>;
    format: TimelineFormat;
    at: string[];
}) {
    const t = useTranslations();
    const date = format.date(cell.day);
    if (cell.kind === "planned") {
        const [first] = cell.planned;
        const title = cell.planned.length === 1 ? t("backups.plannedFor", { date, value: format.time(first.at) }) : t("backups.runsPlannedOn", { count: cell.planned.length, date });
        const fulls = cell.planned.filter((run) => run.full).length;
        // What ages out that day, summed per destination with the oldest backup.
        const aged = new Map<string, { count: number; oldest: string }>();
        for (const run of cell.planned) {
            for (const entry of run.agesOut ?? []) {
                const known = aged.get(entry.destinationId);
                aged.set(entry.destinationId, {
                    count: (known?.count ?? 0) + entry.count,
                    oldest: known && known.oldest < entry.oldest ? known.oldest : entry.oldest,
                });
            }
        }
        return (
            <>
                <p className="font-medium">{title}</p>
                <div className="mt-1 space-y-1 text-muted-foreground">
                    {fulls > 0 && <p>{cell.planned.length === 1 ? t("backups.aFullBackupStartsANew") : t("backups.oneOfThemStartsANew")}</p>}
                    {fulls === 0 && first.full === false && <p>{cell.planned.length === 1 ? t("backups.itAddsToTheRunningChain") : t("backups.theyAddToTheRunningChain")}</p>}
                    {[...aged].map(([destinationId, entry]) => (
                        <p key={destinationId}>
                            {t("common.atDestination")} {destinations.get(destinationId)?.name ?? t("backups.aRemovedDestination")}{" "}
                            {entry.count === 1 ? t("backups.theBackupOfAgesOut", { value: format.dateOf(entry.oldest) }) : t("backups.backupsAgeOutTheOldestOf", { count: entry.count, value: format.dateOf(entry.oldest) })}
                        </p>
                    ))}
                </div>
            </>
        );
    }
    if (cell.kind === "missed" && cell.missed) {
        return (
            <>
                <TooltipHead tone="destructive">{t("backups.runMissed")}</TooltipHead>
                <p className="text-muted-foreground">
                    {cell.missed.runs === 1 ? t("backups.theRunOfDidNotStart", { date, value: format.time(cell.missed.at) }) : t("backups.noneOfItsRunsOfStarted", { date })}
                </p>
            </>
        );
    }
    const backups = t("backups.ofOn", { count: count(cell.runs.length, "backup", undefined, t), name: job.name, date });
    const missingAt = [...new Set(cell.runs.flatMap((run) => run.copies.filter((copy) => copy.state === "missing").map((copy) => copy.destinationId)))];
    return (
        <>
            {cell.kind === "failed" && <TooltipHead tone="destructive">{t("backups.checkFailed")}</TooltipHead>}
            {cell.kind === "missing" && <TooltipHead tone="warning">{t("backups.copyMissing")}</TooltipHead>}
            <p className={cn(cell.kind !== "failed" && cell.kind !== "missing" && "font-medium")}>{backups}</p>
            <div className="mt-1 space-y-1 text-muted-foreground">
                {cell.kind === "failed" && <p>{count(cell.runs.filter((run) => failedCheck(run, at)).length, "backup", undefined, t)} {t("backups.failedTheIntegrityCheck")}</p>}
                {cell.kind === "missing" && missingAt.length > 0 && (
                    <p>{cell.runs.some((run) => hasMissing(run, at)) ? t("backups.missingAt", { value: missingAt.map((id) => destinations.get(id)?.name ?? t("backups.aRemovedDestination")).join(", ") }) : null}</p>
                )}
                {cell.kind === "full" && <p>{t("backups.aFullBackupStartsAChain")}</p>}
                {cell.kind === "incremental" && <p>{t("backups.incrementalBackupsOfAChain")}</p>}
                {cell.kind === "locked" && <p>{t("backups.lockedRetentionLeavesItAloneTimelineCells")}</p>}
            </div>
        </>
    );
}

interface CellProps {
    cell: TimelineCell;
    job: ExplorerJob;
    destinations: Map<string, ExplorerDestination>;
    format: TimelineFormat;
    at: string[];
    picked: boolean;
    /** Opens what the day holds at the cell, which it is handed. */
    onPick: (anchor: HTMLElement) => void;
}

/** A day of a job. One with backups lists them at the cell on a click, the others only tell what they are on hover. */
export function TimelineCellButton({ cell, job, destinations, format, at, picked, onPick }: CellProps) {
    const pickable = cell.runs.length > 0;
    const button = (
        <button
            type="button"
            onClick={pickable ? (event) => onPick(event.currentTarget) : undefined}
            aria-disabled={!pickable}
            aria-haspopup={pickable ? "dialog" : undefined}
            aria-expanded={pickable ? picked : undefined}
            aria-label={`${job.name}, ${format.date(cell.day)}`}
            className={cn(
                "flex h-7 w-full min-w-0 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring/50",
                KINDS[cell.kind],
                pickable ? "cursor-pointer hover:ring-2 hover:ring-foreground/30" : "cursor-default",
                picked && "ring-2 ring-foreground ring-offset-2 ring-offset-card hover:ring-foreground"
            )}
        >
            {mark(cell)}
        </button>
    );
    if (cell.kind === "none") return button;
    return (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent className="max-w-xs">
                <CellTip cell={cell} job={job} destinations={destinations} format={format} at={at} />
            </TooltipContent>
        </Tooltip>
    );
}

/** Days a row has nothing to show for, as one striped bar with what they mean. */
export function TimelineSpanBar({ span, job, retention }: { span: TimelineSpan; job: ExplorerJob; retention: string | null }) {
    const t = useTranslations();
    const text = span.kind === "gone"
        ? t("backups.jobDeletedItsStayUntilYou", { count: count(job.runs, "backup", undefined, t) })
        : t("backups.olderBackupsAgedOut", { detail: retention ? t("backups.theJobKeeps", { value: retention.charAt(0).toLowerCase(), value2: retention.slice(1) }) : "" });
    const Icon = span.kind === "gone" ? Unlink : Scissors;
    // A short span has no room for its words, the hover still names it.
    const wide = span.end - span.start >= 3;
    return (
        <span
            title={text}
            className="flex h-7 min-w-0 items-center justify-center gap-2 overflow-hidden rounded-md border border-dashed border-input bg-[repeating-linear-gradient(135deg,var(--color-muted)_0_6px,transparent_6px_12px)] px-2 text-xs whitespace-nowrap text-muted-foreground"
            style={{ gridColumn: `${span.start + 2} / ${span.end + 3}` }}
        >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            {wide ? <span className="truncate">{text}</span> : <span className="sr-only">{text}</span>}
        </span>
    );
}

const WORST: Record<DayTotal["worst"], string> = { ok: "bg-foreground/55", warning: "bg-warning", destructive: "bg-destructive" };

/** A day in the row of every job: how many backups, as a bar in the color of the worst of them. */
export function TimelineTotal({ total, peak, picked, onPick, format }: {
    total: DayTotal;
    peak: number;
    picked: boolean;
    onPick: (anchor: HTMLElement) => void;
    format: TimelineFormat;
}) {
    const t = useTranslations();
    const height = total.count === 0 ? 0 : Math.max(4, Math.round((total.count / Math.max(peak, 1)) * 26));
    const pickable = !total.planned && total.count > 0;
    return (
        <button
            type="button"
            onClick={pickable ? (event) => onPick(event.currentTarget) : undefined}
            aria-disabled={!pickable}
            aria-haspopup={pickable ? "dialog" : undefined}
            aria-expanded={pickable ? picked : undefined}
            aria-label={`${total.planned ? t("backups.planned", { count: total.count }) : count(total.count, "backup", undefined, t)}, ${format.date(total.day)}`}
            className={cn(
                "flex h-10 min-w-0 flex-col items-center justify-end gap-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                pickable ? "cursor-pointer" : "cursor-default",
                picked && "ring-2 ring-foreground"
            )}
        >
            <span className={cn("text-[10px] tabular-nums", total.planned ? "text-muted-foreground/70" : "text-muted-foreground")}>{total.count || ""}</span>
            {height > 0 && (
                <span
                    className={cn("w-3/4 rounded-t-sm", total.planned ? "border-[1.5px] border-b-0 border-dashed border-foreground/45" : WORST[total.worst])}
                    style={{ height }}
                />
            )}
        </button>
    );
}

/** What the marks of the timeline mean, in its foot. */
export function TimelineLegend() {
    const t = useTranslations();
    const swatch = "flex h-3 w-3.5 shrink-0 items-center justify-center rounded-[4px]";
    return (
        <>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "bg-foreground/55")} />{t("backup.result")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "bg-foreground/85 text-[8px] font-bold text-card")}>F</span>{t("common.full")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "border-2 border-foreground/55")} />{t("jobs.incremental")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "border-2 border-warning bg-warning/20")} />{t("backups.copyMissing")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "bg-destructive")} />{t("backups.checkFailed")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "border-2 border-dashed border-destructive")} />{t("backups.runMissed")}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, "border-[1.5px] border-dashed border-foreground/55")} />{t("common.planned")}</span>
        </>
    );
}
