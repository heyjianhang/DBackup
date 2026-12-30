"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { SortingState } from "@tanstack/react-table";
import { Activity, Boxes, CircleArrowUp, Database, Server, TriangleAlert } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { BackupContextMenu, BackupRowMenu } from "@/components/dashboard/storage/explorer/backup-menus";
import { DestinationTile } from "@/components/dashboard/storage/explorer/explorer-cells";
import { count } from "@/components/dashboard/storage/explorer/explorer-format";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { useOpenRecord } from "@/components/tenant/tenant-actions";
import { useTenantColumns } from "@/components/tenant/tenant-column";
import { withTenantColumn } from "@/components/tenant/tenant-rows";
import { DataTable, type DataTableFilterableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { QuickFilter } from "@/components/ui/quick-filter";
import type { DatabaseOverview, ServersOverview } from "@/services/databases/database-explorer-types";
import { engineOf } from "./database-columns";
import { DatabasesEmpty, DatabasesSkeleton } from "./database-list-parts";
import { useDatabaseData } from "./database-data";
import { serverActions } from "./explorer-actions";
import { ServerCard } from "./server-card";
import { serverColumns } from "./server-columns";
import { matchesQuick, serverHref, serverRows, serversSummary, type ServerQuick, type ServerRow } from "./server-model";

const localizedQuick = localized<{ value: ServerQuick; label: string; dot?: string }[]>((t) => [
    { value: "all", label: t("history.all") },
    { value: "behind", label: t("explorer.behindServersTab"), dot: "bg-warning" },
    { value: "uncovered", label: t("explorer.notAllBackedUp") },
]);

const tenantOfServer = (row: ServerRow) => row.server.tenantId;

/** The Servers tab with every server and database of the overview, which the paged Databases tab does not read. */
export function ServersOfOverview({ canOpenBackups, cards }: Omit<ServersTabProps, "overview">) {
    const t = useTranslations();
    const overview = useDatabaseData<DatabaseOverview>("/api/databases");
    if (!overview.data) {
        return overview.error ? (
            <DatabasesEmpty joined title={t("explorer.theServersCouldNotBeLoadedServersTab")}>
                {overview.error}{" "}
                <Button variant="link" className="h-auto p-0" onClick={overview.reload}>{t("common.tryAgain")}</Button>
            </DatabasesEmpty>
        ) : <DatabasesSkeleton />;
    }
    return <ServersTab overview={overview.data} canOpenBackups={canOpenBackups} cards={cards} />;
}

interface ServersTabProps {
    overview: DatabaseOverview;
    canOpenBackups: boolean;
    /** A phone, which gets cards instead of the table. */
    cards: boolean;
}

/**
 * The Servers tab of the Database Explorer: every database server with its version, how much of
 * it a job backs up, its kept backups and how it answers. A server behind a newer backup of its
 * engine is marked, since a backup restores only onto the same version or a newer one. A click
 * opens the page of the server.
 */
export function ServersTab({ overview, canOpenBackups, cards }: ServersTabProps) {
    const t = useTranslations();
    const router = useRouter();
    const loaded = useDatabaseData<ServersOverview>("/api/databases/servers", t("explorer.theServersCouldNotBeLoaded"));
    const [quick, setQuick] = useState<ServerQuick>("all");
    const [sorting, setSorting] = useState<SortingState>([{ id: "server", desc: false }]);

    const rows = useMemo(() => serverRows(overview, loaded.data), [overview, loaded.data]);
    const shown = useMemo(() => rows.filter((row) => matchesQuick(row, quick)), [rows, quick]);
    const summary = serversSummary(rows);
    const coverage = overview.coverage;
    const backups = loaded.data?.backups ?? false;
    // In All tenants the list holds the servers of every tenant, and one opens in its tenant.
    const { allTenants, nameOf, column: tenantColumn, filter: tenantFilter } = useTenantColumns(tenantOfServer, rows);
    const openRecord = useOpenRecord();
    const open = useCallback((row: ServerRow) => {
        const href = serverHref(row.server.id);
        openRecord(row.server.tenantId, href, () => router.push(href));
    }, [openRecord, router]);
    const tenantName = useCallback((row: ServerRow) => (allTenants ? nameOf(row.server.tenantId) : null), [allTenants, nameOf]);

    const groupsFor = useCallback((row: ServerRow) => serverActions(row.jobIds, {
        coverage,
        canOpenBackups,
        tenantName: tenantName(row),
        onOpen: () => open(row),
        go: (href) => router.push(href),
    }, t), [open, tenantName, coverage, canOpenBackups, router, t]);

    const columns = useMemo(() => withTenantColumn(serverColumns({
        coverage,
        backups,
        biggest: Math.max(0, ...rows.map((row) => row.size ?? 0)),
        renderActions: (row) => <BackupRowMenu name={row.server.name} groups={groupsFor(row)} />,
    }, t), tenantColumn), [coverage, backups, rows, groupsFor, tenantColumn, t]);

    const filterableColumns = useMemo<DataTableFilterableColumn<ServerRow>[]>(() => {
        const engines = [...new Set(rows.map((row) => row.server.adapterId))];
        // The numbers come from the table, so they count what the quick filter and the search leave.
        const byEngine: DataTableFilterableColumn<ServerRow> = {
            id: "engine",
            title: t("common.engine"),
            note: t("explorer.theNumbersCountTheServers"),
            unavailableLabel: t("explorer.noServersWithTheOtherFilters"),
            options: engines.map((adapterId) => ({
                value: adapterId,
                label: kindNames.get(adapterId) ?? adapterId,
                lead: <AdapterIcon adapterId={adapterId} className="size-4 shrink-0" />,
            })),
        };
        return tenantFilter ? [byEngine, tenantFilter] : [byEngine];
    }, [rows, tenantFilter, t]);

    const behind = summary.behind[0];
    return (
        <div className="space-y-4 md:space-y-0">
            <ExplorerStrip
                joined
                cells={[
                    { label: t("explorer.servers"), icon: Server, value: summary.servers.toLocaleString(), extra: t("common.onDatabaseExplorer", { count: count(summary.engines, "engine", undefined, t) }) },
                    { label: t("common.databases"), icon: Database, value: summary.databases.toLocaleString(), extra: coverage ? t("explorer.inAJob", { covered: summary.covered.toLocaleString() }) : t("explorer.asTheServersListThem") },
                    { label: t("explorer.newVersionsServersTab"), icon: CircleArrowUp, value: loaded.data ? loaded.data.newVersions.toLocaleString() : "-", extra: t("common.inTheLast30Days") },
                    backups
                        ? {
                            label: t("explorer.behindServersTab"),
                            icon: TriangleAlert,
                            value: summary.behind.length.toLocaleString(),
                            tone: summary.behind.length > 0 ? "warning" : undefined,
                            extra: behind ? t("explorer.takesNotEveryBackupOfIts", { name: behind.server.name }) : t("explorer.everyServerTakesTheBackupsOf"),
                        }
                        : { label: t("explorer.engines"), icon: Boxes, value: summary.engines.toLocaleString(), extra: t("explorer.kindsOfDatabase") },
                    {
                        label: t("common.online"),
                        icon: Activity,
                        value: summary.online.toLocaleString(),
                        unit: t("common.ofConnectionStrip", { count: summary.servers.toLocaleString() }),
                        tone: summary.online < summary.servers ? "warning" : undefined,
                        extra: summary.online < summary.servers ? t("explorer.notAnswering", { count: count(summary.servers - summary.online, "server", undefined, t) }) : t("explorer.everyServerAnswers"),
                    },
                ]}
            />

            <DataTable
                joined
                columns={columns}
                data={shown}
                searchKey="server"
                searchPlaceholder={t("explorer.searchServers")}
                filterableColumns={filterableColumns}
                initialColumnVisibility={{ engine: false }}
                sorting={sorting}
                onSortingChange={setSorting}
                onRefresh={loaded.reload}
                isLoading={loaded.reloading}
                getRowId={(row) => row.server.id}
                onRowClick={open}
                view={cards ? "cards" : "table"}
                renderCard={(row) => (
                    <ServerCard
                        row={row.original}
                        coverage={coverage}
                        backups={backups}
                        href={serverHref(row.original.server.id)}
                        actions={<BackupRowMenu name={row.original.server.name} groups={groupsFor(row.original)} />}
                        tenantName={tenantName(row.original)}
                    />
                )}
                toolbarExtra={(
                    <QuickFilter
                        aria-label={t("explorer.filterTheServers")}
                        value={quick}
                        onChange={setQuick}
                        options={localizedQuick(t).filter((option) => backups || option.value !== "behind").filter((option) => coverage || option.value !== "uncovered")
                            .map((option) => ({ ...option, count: rows.filter((row) => matchesQuick(row, option.value)).length }))}
                    />
                )}
                renderRowMenu={(row) => (
                    <BackupContextMenu
                        tile={<DestinationTile destination={{ adapterId: row.server.adapterId }} />}
                        title={row.server.name}
                        note={[engineOf(row.server), tenantName(row)].filter(Boolean).join(" · ")}
                        groups={groupsFor(row)}
                        bulk={null}
                    />
                )}
            />
        </div>
    );
}
