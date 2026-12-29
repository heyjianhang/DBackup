"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { ArrowRight, Trash2 } from "lucide-react";
import { kindNames } from "@/components/adapter/connection-columns";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { describeRetention } from "@/components/templates/retention-words";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableFilterableColumn } from "@/components/ui/data-table";
import { cn, formatBytes } from "@/lib/utils";
import type { ExplorerDestination } from "@/services/storage/explorer-types";
import { statesOfJob, typeOfJob, type DestinationJob, type DestinationJobState } from "./destination-model";
import { CopyChips, JobIcon, JobTile } from "./explorer-cells";
import { count } from "./explorer-format";

const localizedStates = localized<{ value: DestinationJobState; label: string }[]>((t) => [
    { value: "deleted", label: t("common.jobDeleted") },
    { value: "missing", label: t("backups.aCopyIsMissingHere") },
    { value: "failed", label: t("backups.aCheckFailed") },
    { value: "locked", label: t("backups.holdsLockedBackups") },
]);

const localizedTypeNames = localized<Record<string, string>>((t) => ({ folders: t("jobs.folders"), system: t("backups.dBackupConfig"), none: t("backups.notFromAJob") }));

interface DestinationJobsProps {
    destination: ExplorerDestination;
    entries: DestinationJob[];
    destinations: Map<string, ExplorerDestination>;
    canDelete: boolean;
    /** Deletes the backups of a deleted job at this destination, after a confirmation. */
    onDelete: (entry: DestinationJob) => void;
}

/**
 * Every job with backups at a destination: how many and how big, the newest, where else they lie
 * and what the retention there keeps. A job that exists lists its backups in the Backups tab, the
 * backups of a deleted job can be deleted here.
 */
export function DestinationJobs({ destination, entries, destinations, canDelete, onDelete }: DestinationJobsProps) {
    const t = useTranslations();
    const [sorting, setSorting] = useState<SortingState>([]);

    const columns = useMemo<ColumnDef<DestinationJob>[]>(() => [
        {
            id: "job",
            accessorFn: (entry) => entry.job.name,
            header: t("common.job"),
            cell: ({ row }) => {
                const { job } = row.original;
                const deleted = job.kind === "deleted";
                return (
                    <div className="flex min-w-0 items-center gap-3">
                        <JobTile job={job} size="sm" />
                        <span className={cn("truncate font-medium", deleted && "text-muted-foreground")}>{job.name}</span>
                        {deleted && <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{t("common.jobDeleted")}</span>}
                    </div>
                );
            },
        },
        {
            id: "backups",
            accessorFn: (entry) => entry.backups,
            header: () => <div className="text-right">{t("nav.backups")}</div>,
            cell: ({ row }) => <div className="text-right font-medium tabular-nums">{row.original.backups}</div>,
        },
        {
            id: "size",
            accessorFn: (entry) => entry.size,
            header: () => <div className="text-right">{t("backups.storedHere")}</div>,
            cell: ({ row }) => <div className="text-right tabular-nums">{formatBytes(row.original.size)}</div>,
        },
        {
            id: "newest",
            accessorFn: (entry) => entry.newest ?? "",
            header: t("backups.newest"),
            cell: ({ row }) => (row.original.newest ? <RelativeTime date={row.original.newest} className="text-sm" /> : <span className="text-muted-foreground">-</span>),
        },
        {
            id: "alsoAt",
            header: t("backups.alsoAt"),
            enableSorting: false,
            cell: ({ row }) => (
                <CopyChips copies={row.original.alsoAt.map((destinationId) => ({ destinationId, state: "stored" as const }))} destinations={destinations} empty={t("backups.onlyHere")} />
            ),
        },
        {
            id: "retention",
            header: t("backups.retention"),
            enableSorting: false,
            cell: ({ row }) => {
                const { job } = row.original;
                const policy = job.retention[destination.id];
                const text = job.kind === "deleted" ? t("backups.keptUntilYouDeleteThem") : policy ? describeRetention(policy, t) : t("common.keepsEverything");
                return <span className="text-sm text-muted-foreground">{text}</span>;
            },
        },
        {
            id: "actions",
            header: "",
            enableSorting: false,
            cell: ({ row }) => {
                const entry = row.original;
                if (entry.job.kind === "deleted") {
                    return canDelete && entry.backups > 0 ? (
                        <div className="flex justify-end">
                            <Button variant="ghost-destructive" size="sm" onClick={() => onDelete(entry)}>
                                <Trash2 />
                                {t("common.delete")} {entry.backups}
                            </Button>
                        </div>
                    ) : null;
                }
                return (
                    <div className="flex justify-end">
                        <Button variant="ghost" size="sm" asChild>
                            <Link href={`/dashboard/backups?job=${encodeURIComponent(entry.job.key)}&at=${encodeURIComponent(destination.id)}`}>
                                {t("backups.showBackups")}
                                <ArrowRight />
                            </Link>
                        </Button>
                    </div>
                );
            },
        },
        // Only here for the filters, the job shows its kind in its tile and its states in its row.
        { id: "type", accessorFn: (entry) => typeOfJob(entry.job), filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)) },
        {
            id: "state",
            accessorFn: (entry) => statesOfJob(entry),
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((state) => value.includes(state)),
        },
    ], [destination, destinations, canDelete, onDelete, t]);

    const filterableColumns = useMemo<DataTableFilterableColumn<DestinationJob>[]>(() => {
        const types = new Map<string, DestinationJob[]>();
        for (const entry of entries) {
            const type = typeOfJob(entry.job);
            types.set(type, [...(types.get(type) ?? []), entry]);
        }
        const note = t("backups.theNumbersCountTheJobs");
        return [
            {
                id: "type",
                title: t("common.type"),
                note,
                options: [...types].map(([type, list]) => ({
                    value: type,
                    label: localizedTypeNames(t)[type] ?? kindNames.get(type) ?? type,
                    lead: <JobIcon job={list[0].job} className="size-4 shrink-0" />,
                    count: list.length,
                })),
            },
            {
                id: "state",
                title: t("common.state"),
                note,
                options: localizedStates(t).map((state) => ({ ...state, count: entries.filter((entry) => statesOfJob(entry).includes(state.value)).length })),
            },
        ];
    }, [entries, t]);

    return (
        <DataTable
            columns={columns}
            data={entries}
            searchKey="job"
            searchPlaceholder={t("common.searchJobs")}
            filterableColumns={filterableColumns}
            initialColumnVisibility={{ type: false, state: false }}
            sorting={sorting}
            onSortingChange={setSorting}
            toolbarNote={
                <p className="px-4 pb-3 text-xs text-muted-foreground">
                    {count(entries.length, "job", undefined, t)} {t("backups.withBackupsAt")} {destination.name}{t("backups.showBackupsListsThemInThe")}
                </p>
            }
            getRowId={(entry) => entry.job.key}
        />
    );
}
