"use client";

import { useTranslations } from "@/i18n/client";
import { Archive, CalendarDays, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PickList, type PickEntry, type PickGroup } from "@/components/ui/pick-list";
import { formatBytes } from "@/lib/utils";
import type { ExplorerDestination, ExplorerJob } from "@/services/storage/explorer-types";
import { copiesIn, runKey } from "./backup-filters";
import { JobIcon } from "./explorer-cells";
import { count, typeLabel } from "./explorer-format";
import { isSharedRun, type ListRun } from "./shared-runs";
import type { TimelineFormat } from "./timeline-cells";
import type { DayKey, TimelinePick, TimelineRow } from "./timeline-model";
import { itemsOfPick, type PickItem } from "./timeline-pick-model";

interface TimelinePickListProps {
    pick: TimelinePick;
    rows: TimelineRow[];
    days: DayKey[];
    today: DayKey;
    destinations: Map<string, ExplorerDestination>;
    format: TimelineFormat;
    at: string[];
    /** The backup opened from the list last, ticked. */
    value: string | null;
    onOpenRun: (run: ListRun) => void;
    /** A run that did not start leads to its job. */
    onOpenJob: (job: ExplorerJob) => void;
    onShowInList: () => void;
}

const idOf = (item: PickItem) => (item.kind === "backup" ? runKey(item.run) : `missed:${item.job.key}:${item.at}`);

/**
 * What a click on the timeline lists, where the click was: the backups of a day by the time of day,
 * of a job in view newest first, or of a job on a day, with a failed check, a missing copy and a run
 * that did not start on top. A backup opens in its details, Show in the list moves to the list view.
 */
export function TimelinePickList({ pick, rows, days, today, destinations, format, at, value, onOpenRun, onOpenJob, onShowInList }: TimelinePickListProps) {
    const t = useTranslations();
    const { look, rest, backups, jobs, databases } = itemsOfPick(rows, days, pick, at);
    const scope = !pick.jobKey ? "day" : pick.from === pick.to ? "cell" : "job";
    const job = pick.jobKey ? rows.find((row) => row.job.key === pick.jobKey)?.job : undefined;
    const names = (ids: string[]) => ids.map((id) => destinations.get(id)?.name ?? t("backups.aRemovedDestination")).join(", ");

    // A day names the job of each entry, a job its day, and a day of a job only the time.
    const nameOf = (item: PickItem) => (scope === "day" ? item.job.name : scope === "job" ? `${format.date(item.day)}, ${format.time(item.at)}` : format.time(item.at));

    const entryOf = (item: PickItem): PickEntry => {
        const name = nameOf(item);
        const icon = scope === "day" ? <JobIcon job={item.job} className="size-4" /> : undefined;
        if (item.kind === "missed") {
            const text = item.runs === 1 ? t("backups.runOfDidNotStart", { value: format.time(item.at) }) : t("backups.noneOfItsRunsStarted", { runs: item.runs });
            return { id: idOf(item), name, meta: t("backups.opensTheJob"), icon, value: `${name} ${text} ${idOf(item)}`, alert: { text, tone: "destructive" } };
        }
        const { run, problem } = item;
        const stored = copiesIn(run, at).filter((copy) => copy.state === "stored").map((copy) => copy.destinationId);
        // A shared backup lies in the archive of its provider, whose destinations stay its own.
        const meta = (isSharedRun(run)
            ? [scope === "day" ? format.time(item.at) : null, run.shared.dump ? formatBytes(run.shared.dump.stored, 1) : null, t("backups.sharedByTimelinePickList", { providerName: run.shared.database.providerName })]
            : [
                scope === "day" ? format.time(item.at) : null,
                run.file.chain ? typeLabel(run.file, t) : null,
                formatBytes(run.file.size, 1),
                stored.length > 0 ? names(stored) : t("backups.noCopyStored"),
            ]).filter((part) => part !== null).join(" · ");
        const alert = problem?.kind === "failed"
            ? { text: t("backups.checkFailed"), tone: "destructive" as const }
            : problem?.kind === "missing"
                ? { text: t("backups.onMissing", { detail: problem.destinationIds.length === 1 ? t("common.copy") : t("common.copies"), names: names(problem.destinationIds) }), tone: "warning" as const }
                : undefined;
        return { id: idOf(item), name, meta, icon, value: `${name} ${meta} ${idOf(item)}`, keywords: alert ? [alert.text] : undefined, alert };
    };

    const groups: PickGroup[] = look.length > 0
        ? [{ heading: t("backups.needsALook"), entries: look.map(entryOf) }, { heading: t("common.everythingElse"), entries: rest.map(entryOf) }]
        : [{ entries: rest.map(entryOf) }];
    const byId = new Map([...look, ...rest].map((item) => [idOf(item), item]));

    const title = scope === "day" ? format.long(pick.from) : scope === "job" ? job?.name ?? t("nav.backups") : `${job?.name ?? t("nav.backups")} · ${format.date(pick.from)}`;
    const holders = [jobs > 0 ? count(jobs, "job", undefined, t) : null, databases > 0 ? count(databases, "shared database", undefined, t) : null].filter(Boolean).join(t("common.and"));
    const note = scope === "day"
        ? backups === 0 ? t("backups.noBackupsThatDay") : t("common.ofSharedServerActions", { backups: count(backups, "backup", undefined, t), namesFor: holders })
        : scope === "job"
            ? t("backups.fromTo", { count: count(backups, "backup", undefined, t), value: format.short(pick.from), detail: pick.to === today ? "today" : format.short(pick.to) })
            : count(backups, "backup", undefined, t);

    return (
        <PickList
            icon={scope === "day" ? CalendarDays : Archive}
            title={title}
            note={note}
            groups={groups}
            value={value}
            emptyText={byId.size === 0 ? (scope === "day" ? t("backups.noBackupThatDay") : t("backups.noBackupInView")) : t("common.nothingMatches")}
            onPick={(id) => {
                const item = byId.get(id);
                if (item?.kind === "backup") onOpenRun(item.run);
                else if (item) onOpenJob(item.job);
            }}
            searchPlaceholder={scope === "day" ? t("backups.searchByJobTimeOrDestination") : t("backups.searchByDateTimeOrDestination")}
            // The list of a whole day is often long, so it takes the height the window leaves.
            listClassName="max-h-[min(30rem,calc(var(--radix-popover-content-available-height)-10rem))]"
            aside={
                <Button type="button" variant="outline" size="sm" onClick={onShowInList}>
                    <List />
                    {t("backups.showInTheList")}
                </Button>
            }
        />
    );
}
