"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { kindNames } from "@/components/adapter/connection-columns";
import { Banner } from "@/components/dashboard/storage/explorer/backup-details";
import { AllTenantsNotice } from "@/components/tenant/all-tenants-notice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { sharesSingleDatabases } from "@/lib/adapters/definitions";
import type { DatabaseOverview, ServerDetails } from "@/services/databases/database-explorer-types";
import { useDatabaseData } from "./database-data";
import { DatabasesEmpty } from "./database-list-parts";
import { ServerDatabases } from "./server-databases";
import { ServerAssignments } from "./server-assignments";
import { ServerPageHead, ServerStrip } from "./server-page-head";
import { ServerVersions } from "./server-versions";

function ServerPageSkeleton() {
    const t = useTranslations();
    return (
        <div className="space-y-4 md:space-y-6" aria-busy="true">
            <span className="sr-only">{t("explorer.loadingTheServer")}</span>
            <div className="flex items-center gap-4">
                <Skeleton className="size-8 rounded-md" />
                <Skeleton className="size-11 rounded-lg" />
                <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-3 w-64" />
                </div>
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-5">
                {Array.from({ length: 5 }, (_, index) => (
                    <div key={index} className="space-y-2 bg-card px-4 py-3">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-5 w-20" />
                    </div>
                ))}
            </div>
            <div className="grid gap-4 md:gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <Skeleton className="h-80 rounded-xl" />
                <Skeleton className="h-80 rounded-xl" />
            </div>
        </div>
    );
}

/** What the card of the tenants needs, null while this DBackup has a single tenant. */
export interface ServerSharing {
    /** The tenant of the server, the one the viewer works in. */
    tenantName: string;
    canAssign: boolean;
}

/**
 * A database server as a page of its own, opened from the Servers tab of the Database Explorer:
 * where it runs, its numbers, every version it ran with the backups of each, and its databases.
 * A server too old for the newest backups of its engine says so on top. With more than one tenant
 * a card below says which tenant sees the backups of each database. In All tenants the page only
 * reads, and a note on top opens it in the tenant of the server.
 */
export function ServerPage({ canOpenBackups, sharing = null }: { canOpenBackups: boolean; sharing?: ServerSharing | null }) {
    const t = useTranslations();
    const searchParams = useSearchParams();
    const serverId = searchParams.get("server");
    const overview = useDatabaseData<DatabaseOverview>("/api/databases");
    const details = useDatabaseData<ServerDetails>(serverId ? `/api/databases/servers/${encodeURIComponent(serverId)}` : null, t("explorer.theServerCouldNotBeLoaded"));
    const data = overview.data;
    const server = data?.servers.find((entry) => entry.id === serverId) ?? null;
    const jobsById = useMemo(() => new Map((data?.jobs ?? []).map((job) => [job.id, job])), [data]);

    if (overview.loading) return <ServerPageSkeleton />;
    if (!data) {
        return (
            <DatabasesEmpty title={t("explorer.theServerCouldNotBeLoadedServerPage")}>
                {overview.error ?? t("common.somethingWentWrong")}{" "}
                <Button variant="link" className="h-auto p-0" onClick={overview.reload}>{t("common.tryAgain")}</Button>
            </DatabasesEmpty>
        );
    }
    if (!server) {
        return (
            <DatabasesEmpty title={t("explorer.thisServerIsNotListed")}>
                {t("explorer.itsConnectionMayHaveBeenRemoved")}
                <div>
                    <Button variant="outline" className="mt-4" asChild>
                        <Link href="/dashboard/explorer?tab=servers">
                            <ArrowLeft />
                            {t("explorer.backToTheServers")}
                        </Link>
                    </Button>
                </div>
            </DatabasesEmpty>
        );
    }

    const databases = data.databases.filter((database) => database.serverId === server.id);
    const jobIds = data.jobs.filter((job) => job.enabled && job.serverId === server.id).map((job) => job.id);
    const behind = details.data?.behind ?? null;
    const kind = kindNames.get(server.adapterId) ?? server.adapterId;

    return (
        <div className="space-y-4 md:space-y-6">
            <AllTenantsNotice tenantId={server.tenantId} />
            <ServerPageHead overview={data} server={server} details={details.data} jobIds={jobIds} canOpenBackups={canOpenBackups} />
            {behind && (
                <Banner tone="warning" icon={TriangleAlert} title={t("explorer.behindServerPage", { serverName: behind.serverName })}>
                    {t("explorer.itsBackupsOf")} {kind} {behind.version} {t("explorer.doNotRestoreOnto")} {server.name}{t("explorer.withServerPage")} {behind.version} {t("explorer.orNewerTheyWould")}
                </Banner>
            )}
            <ServerStrip server={server} details={details.data} databases={databases} coverage={data.coverage} />
            <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <ServerVersions key={server.id} serverId={server.id} />
                <ServerDatabases server={server} databases={databases} jobsById={jobsById} coverage={data.coverage} />
            </div>
            {/* A server of Redis or Valkey gives no database alone, so it has nothing to share. */}
            {sharing && sharesSingleDatabases(server.adapterId) && <ServerAssignments key={server.id} serverId={server.id} serverName={server.name} tenantName={sharing.tenantName} canAssign={sharing.canAssign} />}
        </div>
    );
}
