"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { starterLabel } from "./starter-label";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, ArrowLeft, CalendarClock, ChevronLeft, ChevronRight, History, Play, Square } from "lucide-react";
import { ExecutionStatusBadge } from "@/components/dashboard/widgets/execution-status";
import { Button } from "@/components/ui/button";
import { PickList, PickTrigger, type PickGroup } from "@/components/ui/pick-list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DateDisplay } from "@/components/utils/date-display";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { formatBytes, formatDuration } from "@/lib/utils";
import type { RunDetail, RunNeighbour } from "@/services/history/run-types";
import { CancelRunDialog } from "./cancel-run-dialog";
import { runAgainLabel, startRun } from "./run-actions";
import { RunTile } from "./run-cells";
import { typeLabel } from "./run-format";
import { originOf, runHref, type RunOrigin } from "./run-links";
import type { RunAccess } from "./run-rail";

const localizedStatusWords = localized<Record<string, string>>((t) => ({ Success: t("run.success"), Failed: t("run.failed"), Partial: t("run.partial"), Running: t("run.running"), Pending: t("run.queued"), Cancelled: t("run.cancelled") }));

/** Opens another run of the same job, grouped by day. */
function RunSwitcher({ run, go }: { run: RunDetail; go: (id: string) => void }) {
    const t = useTranslations();
    const [open, setOpen] = useState(false);
    const { formatDate } = useDateFormatter();
    const days = new Map<string, RunNeighbour[]>();
    for (const entry of run.recent) {
        const day = formatDate(entry.startedAt, "P");
        days.set(day, [...(days.get(day) ?? []), entry]);
    }
    const groups: PickGroup[] = [...days].map(([day, entries]) => ({
        heading: day,
        entries: entries.map((entry) => ({
            id: entry.id,
            name: formatDate(entry.startedAt, "p"),
            value: entry.id,
            meta: [localizedStatusWords(t)[entry.status] ?? entry.status, entry.durationMs !== null ? formatDuration(entry.durationMs) : null, entry.size ? formatBytes(entry.size) : null, starterLabel(entry.starter.key, entry.starter.label, t)].filter(Boolean).join(" · "),
        })),
    }));
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <PickTrigger icon={History} size="sm" aria-expanded={open} aria-label={run.job ? t("history.openAnotherRunOfThisJob") : t("history.openAnotherRunOfThisTask")} className="w-full sm:w-64 sm:flex-none">
                    <span className="truncate"><DateDisplay date={run.startedAt} format="Pp" /><span className="text-muted-foreground"> · {localizedStatusWords(t)[run.status]}</span></span>
                </PickTrigger>
            </PopoverTrigger>
            <PopoverContent tone="pick" align="end" className="w-96 overflow-hidden p-0">
                <PickList
                    icon={History}
                    title={t("history.openAnotherRun")}
                    note={t("history.theLastRuns", { value: run.job?.name ?? run.name, count: run.recent.length })}
                    groups={groups}
                    value={run.id}
                    emptyText={t("history.noRunMatches")}
                    searchPlaceholder={t("history.searchByTimeOrState")}
                    onPick={(id) => {
                        setOpen(false);
                        if (id !== run.id) go(id);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

/** Back to where the run was opened from, the run with its facts, and the ways to the runs around it. */
export function RunPageHead({ run, access, onChanged }: { run: RunDetail; access: RunAccess; onChanged: () => void }) {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();
    const from = searchParams.get("from");
    const origin = originOf(from, t);
    const live = run.status === "Running" || run.status === "Pending";
    const [cancelling, setCancelling] = useState(false);
    // Stepping between runs replaces the address, so the arrow still leads back to where the first one was opened.
    const go = (id: string) => router.replace(runHref(id, origin.key as RunOrigin), { scroll: false });
    const back = () => {
        if (from && window.history.length > 1) router.back();
        else router.push(origin.href);
    };
    const facts = [
        typeLabel(run.type, t),
        run.starter.kind === "schedule" ? t("history.byTheSchedule") : t("common.by", { providerName: starterLabel(run.starter.key, run.starter.label, t) }),
        run.durationMs !== null ? t("common.took", { duration: formatDuration(run.durationMs) }) : null,
    ].filter(Boolean).join(" · ");

    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button variant="outline" size="sm" className="shrink-0" onClick={back} aria-label={t("history.backTo", { label: origin.label })}>
                <ArrowLeft />{origin.label}
            </Button>
            <RunTile row={run} size="lg" />
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2.5">
                    <h2 className="truncate text-lg font-semibold tracking-tight">{run.name}</h2>
                    <ExecutionStatusBadge status={run.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground"><DateDisplay date={run.startedAt} format="PPpp" /> · {facts}</p>
            </div>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
                {(run.job || run.checks) && run.recent.length > 1 && <RunSwitcher run={run} go={go} />}
                {(run.job || run.checks) && (
                    <>
                        <Button variant="outline" size="icon" className="size-8" disabled={!run.previous} onClick={() => run.previous && go(run.previous.id)} aria-label={t("history.theRunBefore")}><ChevronLeft /></Button>
                        <Button variant="outline" size="icon" className="size-8" disabled={!run.next} onClick={() => run.next && go(run.next.id)} aria-label={t("history.theRunAfter")}><ChevronRight /></Button>
                    </>
                )}
                {run.job && access.canOpenJobs && (
                    <Button variant="outline" size="sm" asChild><Link href={`/dashboard/jobs?job=${encodeURIComponent(run.job.id)}`}><CalendarClock />{t("history.job")}</Link></Button>
                )}
                {run.job && run.type === "Backup" && access.canOpenBackups && !live && (
                    <Button variant="outline" size="sm" asChild><Link href={`/dashboard/backups?job=${encodeURIComponent(run.job.id)}`}><Archive />{t("history.backups")}</Link></Button>
                )}
                {run.checks && !run.checks.backup && access.canOpenBackups && (
                    <Button variant="outline" size="sm" asChild><Link href="/dashboard/backups"><Archive />{t("history.backups")}</Link></Button>
                )}
                {run.job && run.type === "Backup" && access.canExecute && !live && (
                    <Button variant="outline" size="sm" onClick={() => void startRun(run.job!.id, run.job!.name, t).then((id) => (id ? go(id) : onChanged()))}><Play />{runAgainLabel(run, t)}</Button>
                )}
                {live && access.cancels.includes(run.type) && (
                    <Button variant="outline" size="sm" tone="destructive" className="border-tone/50 text-tone hover:text-tone" onClick={() => setCancelling(true)}><Square />{t("run.cancel")}</Button>
                )}
            </div>
            <CancelRunDialog run={cancelling ? run : null} onClose={() => setCancelling(false)} onCancelled={onChanged} />
        </div>
    );
}
