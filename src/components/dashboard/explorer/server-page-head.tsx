"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Archive, ArrowLeft, ArrowRight, ArrowUpRight, Database, Hash, Layers, Server, Tag } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { count } from "@/components/dashboard/storage/explorer/explorer-format";
import { ExplorerStrip, type StripCell } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { useTenantName, useTenantView } from "@/components/tenant/tenant-view";
import { Button } from "@/components/ui/button";
import { PickList, PickTrigger, type PickGroup } from "@/components/ui/pick-list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DateDisplay } from "@/components/utils/date-display";
import { formatBytes } from "@/lib/utils";
import type { DatabaseOverview, ExplorerDatabase, ExplorerServer, ServerDetails } from "@/services/databases/database-explorer-types";
import { engineOf } from "./database-columns";
import { backupsHref } from "./database-data";
import { compactCount } from "./database-model";
import { serverHref } from "./server-model";

const localizedStatus = localized<Record<ExplorerServer["status"], string>>((t) => ({ ONLINE: "online", DEGRADED: t("common.missedItsLastCheckServerPageHead"), OFFLINE: "offline" }));

/** Opens another server, grouped by engine. In All tenants each server names its tenant. */
function ServerSwitcher({ overview, current }: { overview: DatabaseOverview; current: ExplorerServer }) {
    const t = useTranslations();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const { allTenants } = useTenantView();
    const nameOf = useTenantName();
    const engines = [...new Set(overview.servers.map((server) => server.adapterId))];
    const groups: PickGroup[] = engines.map((adapterId) => ({
        heading: kindNames.get(adapterId) ?? adapterId,
        entries: overview.servers.filter((server) => server.adapterId === adapterId).map((server) => ({
            id: server.id,
            name: server.name,
            value: `${server.name} ${kindNames.get(server.adapterId) ?? server.adapterId}`,
            meta: [engineOf(server), allTenants ? nameOf(server.tenantId) : null].filter(Boolean).join(" · "),
            icon: <AdapterIcon adapterId={server.adapterId} className="size-4" />,
        })),
    }));

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <PickTrigger
                    icon={Server}
                    size="sm"
                    leading={<AdapterIcon adapterId={current.adapterId} className="size-4 shrink-0" />}
                    aria-expanded={open}
                    aria-label={t("explorer.openAnotherServer")}
                    className="w-full sm:w-72 sm:flex-none"
                >
                    <span className="truncate">
                        {current.name}
                        <span className="text-muted-foreground"> · {kindNames.get(current.adapterId) ?? current.adapterId}</span>
                    </span>
                </PickTrigger>
            </PopoverTrigger>
            <PopoverContent tone="pick" align="end" className="w-80 overflow-hidden p-0">
                <PickList
                    icon={Server}
                    title={t("explorer.openAnotherServer")}
                    note={t("explorer.on", { count: count(overview.servers.length, "server", undefined, t), count2: count(engines.length, "engine", undefined, t) })}
                    groups={groups}
                    value={current.id}
                    emptyText={t("explorer.noServerMatches")}
                    onPick={(id) => {
                        setOpen(false);
                        if (id !== current.id) router.push(serverHref(id));
                    }}
                    searchPlaceholder={t("explorer.searchByServerOrEngine")}
                />
            </PopoverContent>
        </Popover>
    );
}

interface ServerPageHeadProps {
    overview: DatabaseOverview;
    server: ExplorerServer;
    details: ServerDetails | null;
    /** The enabled jobs of the server. */
    jobIds: string[];
    canOpenBackups: boolean;
}

/** Back to the list, the server with where it runs, a switch to another one, and its backups and connection. */
export function ServerPageHead({ overview, server, details, jobIds, canOpenBackups }: ServerPageHeadProps) {
    const t = useTranslations();
    const address = details?.address ? t("explorer.onServerPageHead", { address: details.address }) : "";
    const latency = server.status === "ONLINE" && details?.latencyMs != null ? t("explorer.ms", { latencyMs: details.latencyMs }) : "";
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button variant="outline" size="icon" className="size-8 shrink-0" asChild>
                <Link href="/dashboard/explorer?tab=servers" aria-label={t("explorer.backToTheServers")}>
                    <ArrowLeft />
                </Link>
            </Button>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-muted" aria-hidden="true">
                <AdapterIcon adapterId={server.adapterId} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold tracking-tight">{server.name}</h2>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{engineOf(server)}{address} · {localizedStatus(t)[server.status]}{latency}</p>
            </div>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
                <ServerSwitcher overview={overview} current={server} />
                {canOpenBackups && overview.coverage && jobIds.length > 0 && (
                    <Button variant="outline" size="sm" asChild>
                        <Link href={backupsHref(jobIds)}>
                            <ArrowRight />
                            {t("history.backups")}
                        </Link>
                    </Button>
                )}
                <Button variant="outline" size="sm" asChild>
                    <Link href="/dashboard/connections">
                        <ArrowUpRight />
                        {t("common.openConnection")}
                    </Link>
                </Button>
            </div>
        </div>
    );
}

/** The numbers of a server: its version, its databases, their size, its kept backups and how often it answered. */
export function ServerStrip({ server, details, databases, coverage }: {
    server: ExplorerServer;
    details: ServerDetails | null;
    databases: ExplorerDatabase[];
    coverage: boolean;
}) {
    const t = useTranslations();
    const instance = databases.find((database) => database.kind === "instance") ?? null;
    const sized = databases.filter((database) => database.sizeInBytes !== null);
    const size = sized.reduce((sum, database) => sum + (database.sizeInBytes ?? 0), 0);
    const [value, unit] = sized.length > 0 ? formatBytes(size, 1).split(" ") : ["-", undefined];
    const covered = databases.filter((database) => database.jobIds.length > 0).length;
    const holds: StripCell = instance
        ? { label: t("common.keys"), icon: Hash, value: compactCount(instance.keyCount ?? 0), extra: t("explorer.inOfDatabases", { count: instance.logical.length, value: instance.logical.length + instance.emptyLogical }) }
        : { label: t("common.databases"), icon: Database, value: databases.length.toLocaleString(), extra: coverage ? t("explorer.inAJob", { covered: covered.toLocaleString() }) : t("explorer.asTheServerListsThem") };

    return (
        <ExplorerStrip
            cells={[
                {
                    label: t("common.version"),
                    icon: Tag,
                    value: server.version ?? "-",
                    extra: server.versionSince
                        ? <>{t("common.since")} <DateDisplay date={server.versionSince} format="P" />{server.previousVersion ? t("explorer.beforeServerColumns", { previousVersion: server.previousVersion }) : ""}</>
                        : t("explorer.noChangeSeen"),
                },
                holds,
                { label: t("common.stored"), icon: Layers, value, unit, extra: sized.length === 0 ? t("explorer.notToldToThisLogin") : t("common.inServerPageHead", { count: count(sized.length, "database", undefined, t) }) },
                details?.keptBackups != null
                    ? {
                        label: t("nav.backups"),
                        icon: Archive,
                        value: details.keptBackups.toLocaleString(),
                        unit: t("explorer.keptUnit"),
                        extra: details.lastBackupAt ? <>{t("common.theLast")} <RelativeTime date={details.lastBackupAt} /></> : t("explorer.noJobBacksItUp"),
                    }
                    : { label: t("nav.backups"), icon: Archive, value: "-", extra: details ? t("explorer.needsThePermissionToSeeBackups") : " " },
                {
                    label: t("common.online"),
                    icon: Activity,
                    value: details?.uptime != null ? details.uptime.toLocaleString() : "-",
                    unit: details?.uptime != null ? "%" : undefined,
                    tone: details?.uptime != null && details.uptime < 99 ? "warning" : undefined,
                    extra: details?.uptime != null ? t("explorer.in30Days", { detail: details.latencyMs != null ? t("explorer.msNow", { latencyMs: details.latencyMs }) : "" }) : t("explorer.noChecksYet"),
                },
            ]}
        />
    );
}
