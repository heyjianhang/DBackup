"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { DumpSizeCell, ProviderChip } from "@/components/dashboard/shared/shared-cells";
import { cn } from "@/lib/utils";
import type { ExplorerDestination, ExplorerJob } from "@/services/storage/explorer-types";
import { copiesIn, isLocked, verificationOf } from "./backup-filters";
import { BackupFlags, CopyChips, IntegrityBadge, JobTile, MadeAt, SizeCell, StartedBy, TypeChip } from "./explorer-cells";
import { contentsOf, snapshotBytes } from "./explorer-format";
import { SharedJobCell, SharedStartedBy, SharedTypeChip } from "./shared-run-cells";
import { isSharedRun, type ListRun } from "./shared-runs";

interface BackupColumnOptions {
    jobs: Map<string, ExplorerJob>;
    destinations: Map<string, ExplorerDestination>;
    /** The destinations of the filter, which the copies, the check and the lock are counted at. */
    at: string[];
    onOpen: (run: ListRun) => void;
    renderActions: (run: ListRun) => React.ReactNode;
}

/** The job of a backup, dimmed with a chip when the job was deleted. */
function JobCell({ job }: { job: ExplorerJob | undefined }) {
    const t = useTranslations();
    return (
        <span className="inline-flex min-w-0 items-center gap-2.5 text-sm">
            {job && <JobTile job={job} size="sm" />}
            <span className={cn("truncate font-medium", job?.kind !== "job" && "text-muted-foreground")}>{job?.name ?? t("backups.withoutAJob")}</span>
            {job?.kind === "deleted" && <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-muted px-1.5 text-[11px] font-medium">{t("common.jobDeleted")}</span>}
        </span>
    );
}

/**
 * The columns of the list of every backup. The Columns menu decides which of them show. A backup of
 * a shared database fills them with its database, its provider and the size of its dump.
 */
export function backupColumns({ jobs, destinations, at, onOpen, renderActions }: BackupColumnOptions, t = english): ColumnDef<ListRun>[] {
    return [
        {
            id: "backup",
            // The name is what the search looks for, the date is what the column sorts by.
            accessorFn: (run) => run.file.name,
            header: t("backup.result"),
            sortingFn: (a, b) => Date.parse(a.original.createdAt) - Date.parse(b.original.createdAt),
            meta: { label: t("backup.result"), pin: "start" },
            cell: ({ row }) => (
                <button type="button" onClick={() => onOpen(row.original)} className="min-w-0 text-left outline-none focus-visible:underline">
                    <MadeAt file={row.original.file} />
                </button>
            ),
        },
        {
            id: "job",
            accessorFn: (run) => (isSharedRun(run) ? run.shared.database.databaseName : jobs.get(run.jobKey)?.name ?? ""),
            header: t("common.job"),
            meta: { label: t("common.job") },
            cell: ({ row }) => {
                const run = row.original;
                return isSharedRun(run) ? <SharedJobCell row={run.shared} /> : <JobCell job={jobs.get(run.jobKey)} />;
            },
        },
        { id: "type", header: t("common.type"), meta: { label: t("common.type") }, cell: ({ row }) => (isSharedRun(row.original) ? <SharedTypeChip /> : <TypeChip file={row.original.file} />) },
        {
            id: "startedBy",
            header: t("history.starter"),
            meta: { label: t("history.starter") },
            cell: ({ row }) => (isSharedRun(row.original) ? <SharedStartedBy row={row.original.shared} /> : <StartedBy file={row.original.file} />),
        },
        {
            id: "inside",
            header: t("backups.whatIsInside"),
            meta: { label: t("backups.whatIsInside"), defaultHidden: true },
            cell: ({ row }) => (
                <span className="block max-w-56 truncate text-sm">{isSharedRun(row.original) ? row.original.shared.databaseName : contentsOf(row.original.file, t)}</span>
            ),
        },
        {
            id: "size",
            // A shared backup without a size read yet sorts below every other.
            accessorFn: (run) => (isSharedRun(run) ? run.shared.dump?.stored ?? -1 : snapshotBytes(run.file)),
            header: () => <div className="text-right">{t("history.size")}</div>,
            meta: { label: t("history.size") },
            cell: ({ row }) => (isSharedRun(row.original) ? <DumpSizeCell row={row.original.shared} /> : <SizeCell file={row.original.file} />),
        },
        {
            id: "at",
            header: t("backups.storedAt"),
            meta: { label: t("backups.storedAt") },
            cell: ({ row }) => (isSharedRun(row.original)
                ? <ProviderChip name={row.original.shared.database.providerName} />
                : <CopyChips copies={copiesIn(row.original, at)} destinations={destinations} />),
        },
        {
            id: "integrity",
            header: t("backups.integrity"),
            meta: { label: t("backups.integrity") },
            cell: ({ row }) => <IntegrityBadge verification={verificationOf(row.original, at)} />,
        },
        {
            id: "flags",
            header: "",
            meta: { label: t("backups.lockedAndEncrypted") },
            cell: ({ row }) => <BackupFlags file={{ locked: isLocked(row.original, at), isEncrypted: row.original.file.isEncrypted }} />,
        },
        {
            id: "actions",
            header: "",
            meta: { pin: "end", label: t("common.actions") },
            cell: ({ row }) => <div className="flex justify-end">{renderActions(row.original)}</div>,
        },
        // Only here for the State filter. What it leaves is worked out in backup-filters.ts.
        { id: "state", header: t("common.state"), meta: { label: t("common.state"), filterOnly: true } },
    ];
}
