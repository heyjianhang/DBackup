"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArrowLeft, ArrowRight, CalendarClock, Database, Hash, Layers, RefreshCw, Server, Table2, Tag } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { count } from "@/components/dashboard/storage/explorer/explorer-format";
import { ExplorerStrip, type StripCell } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { useTenantName, useTenantView } from "@/components/tenant/tenant-view";
import { Button } from "@/components/ui/button";
import { PickList, PickTrigger, type PickEntry, type PickGroup } from "@/components/ui/pick-list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DateDisplay } from "@/components/utils/date-display";
import { formatBytes } from "@/lib/utils";
import type { DatabaseOverview, ExplorerDatabase, ExplorerDbJob, ExplorerServer } from "@/services/databases/database-explorer-types";
import { engineOf } from "./database-columns";
import { backupsHref } from "./database-data";
import { compactCount, databaseHref } from "./database-model";

function entryOf(database: ExplorerDatabase, server: ExplorerServer, t = english): PickEntry {
    const instance = database.kind === "instance";
    const facts = instance
        ? [engineOf(server), t("common.keysDatabaseColumns", { compactCount: compactCount(database.keyCount ?? 0) })]
        : [database.sizeInBytes !== null ? formatBytes(database.sizeInBytes) : null, database.tableCount !== null ? count(database.tableCount, "table", undefined, t) : null];
    return {
        id: database.key,
        name: database.name,
        // Databases of one name live on several servers.
        value: instance ? `${server.name} ${kindNames.get(server.adapterId) ?? server.adapterId}` : `${database.name} ${server.name}`,
        meta: facts.filter(Boolean).join(" · ") || engineOf(server),
        icon: <AdapterIcon adapterId={server.adapterId} className="size-4" />,
    };
}

/** Opens another database of any server, grouped by server like the timeline. In All tenants each server names its tenant. */
function DatabaseSwitcher({ overview, current, server }: { overview: DatabaseOverview; current: ExplorerDatabase; server: ExplorerServer }) {
    const t = useTranslations();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const { allTenants } = useTenantView();
    const nameOf = useTenantName();
    const groups: PickGroup[] = overview.servers.map((entry) => ({
        heading: [entry.name, allTenants ? nameOf(entry.tenantId) : null].filter(Boolean).join(" · "),
        entries: overview.databases.filter((database) => database.serverId === entry.id).map((database) => entryOf(database, entry, t)),
    }));

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <PickTrigger
                    icon={Database}
                    size="sm"
                    leading={<AdapterIcon adapterId={server.adapterId} className="size-4 shrink-0" />}
                    aria-expanded={open}
                    aria-label={t("explorer.openAnotherDatabase")}
                    className="w-full sm:w-72 sm:flex-none"
                >
                    <span className="truncate">
                        {current.name}
                        <span className="text-muted-foreground"> · {current.kind === "instance" ? kindNames.get(server.adapterId) ?? server.adapterId : server.name}</span>
                    </span>
                </PickTrigger>
            </PopoverTrigger>
            <PopoverContent tone="pick" align="end" className="w-80 overflow-hidden p-0">
                <PickList
                    icon={Database}
                    title={t("explorer.openAnotherDatabase")}
                    note={t("explorer.on", { count: count(overview.databases.length, "database", undefined, t), count2: count(overview.servers.length, "server", undefined, t) })}
                    groups={groups}
                    value={current.key}
                    emptyText={t("common.noDatabaseMatches")}
                    onPick={(key) => {
                        setOpen(false);
                        const picked = overview.databases.find((database) => database.key === key);
                        if (picked && picked.key !== current.key) router.push(databaseHref(picked));
                    }}
                    searchPlaceholder={t("explorer.searchByDatabaseOrServer")}
                />
            </PopoverContent>
        </Popover>
    );
}

interface DatabasePageHeadProps {
    overview: DatabaseOverview;
    database: ExplorerDatabase;
    server: ExplorerServer;
    jobs: ExplorerDbJob[];
    canOpenBackups: boolean;
}

/** Back to the list, what is open with its server, a switch to another one, and its backups and jobs. */
export function DatabasePageHead({ overview, database, server, jobs, canOpenBackups }: DatabasePageHeadProps) {
    const t = useTranslations();
    const facts = database.kind === "instance" ? t("explorer.backedUpAsAWholeEvery", { engineOf: engineOf(server) }) : t("explorer.aDatabaseOf", { name: server.name, engineOf: engineOf(server) });
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button variant="outline" size="icon" className="size-8 shrink-0" asChild>
                <Link href="/dashboard/explorer" aria-label={t("explorer.backToTheDatabaseExplorer")}>
                    <ArrowLeft />
                </Link>
            </Button>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-muted" aria-hidden="true">
                <AdapterIcon adapterId={server.adapterId} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold tracking-tight">{database.name}</h2>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{facts}</p>
            </div>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
                <DatabaseSwitcher overview={overview} current={database} server={server} />
                {canOpenBackups && overview.coverage && jobs.length > 0 && (
                    <Button variant="outline" size="sm" asChild>
                        <Link href={backupsHref(jobs.map((job) => job.id))}>
                            <ArrowRight />
                            {t("history.backups")}
                        </Link>
                    </Button>
                )}
                {overview.coverage && (
                    <Button variant="outline" size="sm" asChild>
                        <Link href={jobs.length > 0 ? `/dashboard/jobs?job=${encodeURIComponent(jobs[0].id)}` : "/dashboard/jobs"}>
                            <CalendarClock />
                            {jobs.length === 0 ? t("explorer.openJobs") : jobs.length === 1 ? t("history.job") : t("common.openDatabasePageHead", { value: jobs[0].name })}
                        </Link>
                    </Button>
                )}
            </div>
        </div>
    );
}

/** The numbers of a database, or of an instance with its databases and keys. */
export function DatabaseStrip({ database, server, jobs, coverage, jobsById }: {
    database: ExplorerDatabase;
    server: ExplorerServer;
    jobs: ExplorerDbJob[];
    coverage: boolean;
    jobsById: Map<string, ExplorerDbJob>;
}) {
    const t = useTranslations();
    const last = database.lastBackup;
    const [size, unit] = database.sizeInBytes === null ? ["-", undefined] : formatBytes(database.sizeInBytes, 1).split(" ");
    const total = database.logical.length + database.emptyLogical;
    const holds: StripCell[] = database.kind === "instance"
        ? [
            { label: t("common.databases"), icon: Database, value: total.toLocaleString(), extra: t("explorer.holdKeys", { count: database.logical.length.toLocaleString() }) },
            { label: t("common.keys"), icon: Hash, value: (database.keyCount ?? 0).toLocaleString(), extra: server.readAt ? <>{t("explorer.counted")} <RelativeTime date={server.readAt} /></> : t("explorer.notCountedYet") },
        ]
        : [
            { label: t("common.tables"), icon: Table2, value: database.tableCount === null ? "-" : database.tableCount.toLocaleString(), extra: database.tableCount === null ? t("explorer.notToldByTheServer") : t("explorer.asTheServerListsThem") },
            { label: t("history.size"), icon: Layers, value: size, unit, extra: database.sizeInBytes === null ? t("explorer.notToldByTheServer") : t("common.onDatabaseExplorer", { count: server.name }) },
        ];

    return (
        <ExplorerStrip
            cells={[
                ...holds,
                coverage
                    ? {
                        label: t("explorer.backedUpBy"),
                        icon: CalendarClock,
                        value: jobs.length === 0 ? t("explorer.noJob") : jobs.length.toLocaleString(),
                        unit: jobs.length > 0 ? (t.unit(jobs.length, "job", "jobs")) : undefined,
                        tone: jobs.length === 0 ? "warning" : undefined,
                        extra: jobs.length === 0 ? t("explorer.nothingBacksItUp") : jobs.map((job) => job.name).join(", "),
                    }
                    : { label: t("common.server"), icon: Server, value: server.name, extra: engineOf(server) },
                coverage
                    ? {
                        label: t("common.lastBackup"),
                        icon: Archive,
                        value: last ? <RelativeTime date={last.at} /> : "-",
                        extra: last ? `${jobsById.get(last.jobId)?.name ?? t("common.aDeletedJob")}${last.size !== null ? `, ${formatBytes(last.size)}` : ""}` : jobs.length > 0 ? t("common.noRunYet") : t("common.neverApiKeyCells"),
                    }
                    : { label: t("common.read"), icon: RefreshCw, value: server.readAt ? <RelativeTime date={server.readAt} /> : "-", extra: t("explorer.fromTheServer") },
                {
                    label: t("common.version"),
                    icon: Tag,
                    value: server.version ?? "-",
                    extra: server.previousVersion && server.versionSince
                        ? <>{server.previousVersion} {t("explorer.beforeSince")} <DateDisplay date={server.versionSince} format="P" /></>
                        : t("explorer.noChangeSeen"),
                },
            ]}
        />
    );
}
