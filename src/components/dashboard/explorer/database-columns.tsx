"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarClock, TriangleAlert } from "lucide-react";
import { kindNames } from "@/components/adapter/connection-columns";
import { DestinationTile } from "@/components/dashboard/storage/explorer/explorer-cells";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { cn, formatBytes } from "@/lib/utils";
import type { ExplorerDatabase, ExplorerDbJob, ExplorerServer } from "@/services/databases/database-explorer-types";
import { compactCount, databaseHref, statesOf } from "./database-model";
import { RecordLink } from "./record-link";

/** A job that backs up a database, as a small chip with its name. */
export function JobChip({ name }: { name: string }) {
    return (
        <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">
            <CalendarClock className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{name}</span>
        </span>
    );
}

/** A database that no enabled job backs up. */
export function NoJobChip() {
    const t = useTranslations();
    return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-warning/70 px-1.5 py-0.5 text-xs font-medium text-warning">
            <TriangleAlert className="size-3" aria-hidden="true" />
            {t("explorer.inNoJob")}
        </span>
    );
}

/** The jobs that back up a database, the first two by name and the rest counted. */
export function JobsCell({ jobIds, jobsById }: { jobIds: string[]; jobsById: Map<string, ExplorerDbJob> }) {
    const t = useTranslations();
    if (jobIds.length === 0) return <NoJobChip />;
    const names = jobIds.map((id) => jobsById.get(id)?.name ?? t("explorer.unknownJob"));
    return (
        <span className="flex min-w-0 flex-wrap items-center gap-1">
            {names.slice(0, 2).map((name) => <JobChip key={name} name={name} />)}
            {names.length > 2 && <span className="text-xs text-muted-foreground" title={names.slice(2).join(", ")}>+{names.length - 2}</span>}
        </span>
    );
}

/** What an entry is beside its name: the engine, and for an instance how many of its databases hold keys. */
export function subOf(database: ExplorerDatabase, server: ExplorerServer | undefined, t = english): string {
    if (database.kind === "database") return engineOf(server);
    const total = database.logical.length + database.emptyLogical;
    return t("explorer.ofDatabasesHoldKeys", { engineOf: engineOf(server), count: database.logical.length, total });
}

/** The tables of a database, or the keys of an instance. */
export function holdsOf(database: ExplorerDatabase, t = english): string {
    if (database.kind === "instance") return t("common.keysDatabaseColumns", { compactCount: compactCount(database.keyCount ?? 0) });
    return database.tableCount === null ? "-" : database.tableCount.toLocaleString();
}

/** The version of a server in words, "PostgreSQL 16.4". */
export function engineOf(server: Pick<ExplorerServer, "adapterId" | "version"> | undefined): string {
    if (!server) return "";
    const kind = kindNames.get(server.adapterId) ?? server.adapterId;
    return server.version ? `${kind} ${server.version}` : kind;
}

interface ColumnsInput {
    serversById: Map<string, ExplorerServer>;
    jobsById: Map<string, ExplorerDbJob>;
    /** Whether the viewer may see jobs. Without it the list has no coverage. */
    coverage: boolean;
    /** The size of the biggest database, the full length of the bars. */
    biggest: number;
    renderActions: (database: ExplorerDatabase) => React.ReactNode;
}

/** The columns of the list of databases, with four only for the filters. */
export function databaseColumns({ serversById, jobsById, coverage, biggest, renderActions }: ColumnsInput, t = english): ColumnDef<ExplorerDatabase>[] {
    const jobsOf = (database: ExplorerDatabase) => (database.jobIds.length > 0 ? database.jobIds : ["none"]);
    const stateOf = (database: ExplorerDatabase) => statesOf(database, serversById.get(database.serverId), coverage);
    const columns: ColumnDef<ExplorerDatabase>[] = [
        {
            id: "database",
            accessorFn: (database) => database.name,
            header: t("common.database"),
            cell: ({ row }) => {
                const server = serversById.get(row.original.serverId);
                return (
                    <div className="flex min-w-0 items-center gap-3">
                        <DestinationTile destination={{ adapterId: server?.adapterId ?? "" }} />
                        <div className="min-w-0">
                            {/* The keyboard way in, a click anywhere on the row opens it too. */}
                            <RecordLink
                                href={databaseHref(row.original)}
                                tenantId={row.original.tenantId}
                                className="block truncate rounded-sm font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50"
                            >
                                {row.original.name}
                            </RecordLink>
                            <p className="truncate text-xs text-muted-foreground">{subOf(row.original, server, t)}</p>
                        </div>
                    </div>
                );
            },
        },
        {
            id: "serverName",
            accessorFn: (database) => serversById.get(database.serverId)?.name ?? "",
            header: t("common.server"),
            cell: ({ row }) => {
                const server = serversById.get(row.original.serverId);
                return (
                    <div className="flex min-w-0 items-center gap-2 text-sm">
                        <span className="truncate">{server?.name}</span>
                        {server && server.status !== "ONLINE" && (
                            <span className={cn("size-1.5 shrink-0 rounded-full", server.status === "OFFLINE" ? "bg-destructive" : "bg-warning")} title={server.status === "OFFLINE" ? t("common.offline") : t("common.missedItsLastCheck")} />
                        )}
                    </div>
                );
            },
        },
        {
            id: "size",
            accessorFn: (database) => database.sizeInBytes ?? -1,
            header: t("history.size"),
            cell: ({ row }) => {
                const size = row.original.sizeInBytes;
                if (size === null) {
                    const why = row.original.kind === "instance" ? t("explorer.theServerTellsNoSizeOf") : t("explorer.theServerDoesNotTellThe");
                    return <span className="text-sm text-muted-foreground" title={why}>-</span>;
                }
                return (
                    <div className="min-w-0">
                        <div className="text-sm tabular-nums">{formatBytes(size)}</div>
                        <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                            <div className="h-full rounded-full bg-foreground/80" style={{ width: `${Math.max(biggest > 0 ? size / biggest : 0, 0.02) * 100}%` }} />
                        </div>
                    </div>
                );
            },
        },
        {
            id: "tables",
            accessorFn: (database) => database.tableCount ?? -1,
            header: () => <div className="text-right">{t("common.tables")}</div>,
            cell: ({ row }) => (
                <div className={cn("text-right text-sm whitespace-nowrap tabular-nums", row.original.tableCount === null && row.original.kind === "database" && "text-muted-foreground")}>
                    {holdsOf(row.original, t)}
                </div>
            ),
        },
    ];

    if (coverage) {
        columns.push(
            {
                id: "jobs",
                header: t("explorer.backedUpBy"),
                enableSorting: false,
                cell: ({ row }) => <JobsCell jobIds={row.original.jobIds} jobsById={jobsById} />,
            },
            {
                id: "last",
                accessorFn: (database) => (database.lastBackup ? Date.parse(database.lastBackup.at) : 0),
                header: t("common.lastBackup"),
                cell: ({ row }) => {
                    const last = row.original.lastBackup;
                    if (!last) return <span className="text-sm text-muted-foreground">{row.original.jobIds.length > 0 ? t("explorer.notYet") : t("common.never")}</span>;
                    return (
                        <div className="min-w-0 text-sm">
                            <RelativeTime date={last.at} className="whitespace-nowrap" />
                            <p className="truncate text-xs text-muted-foreground">
                                {jobsById.get(last.jobId)?.name ?? t("common.aDeletedJob")}
                                {last.size !== null && ` · ${formatBytes(last.size)}`}
                            </p>
                        </div>
                    );
                },
            },
        );
    }

    columns.push(
        { id: "actions", header: "", enableSorting: false, cell: ({ row }) => <div className="flex justify-end">{renderActions(row.original)}</div> },
        // Only here for the filters.
        { id: "server", accessorFn: (database) => database.serverId, filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)) },
        { id: "engine", accessorFn: (database) => serversById.get(database.serverId)?.adapterId ?? "", filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)) },
        // A database counts once for each of its jobs and states in the numbers of the filters, not as one list.
        {
            id: "job",
            accessorFn: jobsOf,
            getUniqueValues: jobsOf,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((jobId) => value.includes(jobId)),
        },
        {
            id: "state",
            accessorFn: stateOf,
            getUniqueValues: stateOf,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((state) => value.includes(state)),
        },
    );
    return columns;
}
