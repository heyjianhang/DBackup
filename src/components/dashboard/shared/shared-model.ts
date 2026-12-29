import { english } from "@/i18n/translate";
import type { SharedBackup, SharedBackupRef, SharedDatabase, SharedOverview, SharedPlace } from "@/services/tenant/shared-databases";
import type { SharedOnDemand } from "@/services/tenant/shared-on-demand";

/**
 * The rules of the backups shared with a tenant as plain functions: the rows of the Backups page,
 * who started them, and the words of a restore and of a backup on demand. A row is one backup of one
 * database another tenant's server gives to this tenant. A database that moved to another server is
 * one database, and its backups of the servers before belong to it.
 */

/** One backup with the database it belongs to. */
export interface SharedRow extends SharedBackup {
    database: SharedDatabase;
}

/** One key per database of a server, since two servers can hold a database of the same name. */
export function sharedKey(database: Pick<SharedDatabase, "sourceId" | "databaseName">): string {
    return `${database.sourceId}/${database.databaseName}`;
}

/** Whether a database is no longer the tenant's, or its server was deleted. Its backups of before stay to download. */
export function isFormer(database: Pick<SharedDatabase, "until" | "serverGone">): boolean {
    return database.until !== null || database.serverGone;
}

/** The tag beside a database that only downloads. */
export function formerLabel(database: Pick<SharedDatabase, "until" | "serverGone">, t = english): string {
    return database.serverGone ? t("shared.serverDeleted") : t("shared.former");
}

/** The server and name a backup was made at, when the database lived there before it moved. */
export function madeAt(row: Pick<SharedRow, "sourceId" | "databaseName" | "database">): SharedPlace | null {
    if (row.sourceId === row.database.sourceId && row.databaseName === row.database.databaseName) return null;
    return row.database.movedFrom.find((place) => place.sourceId === row.sourceId && place.databaseName === row.databaseName) ?? null;
}

/** "made as shop on Old MySQL", for a backup of a database that moved since. */
export function madeAtText(place: Pick<SharedPlace, "serverName" | "databaseName">, databaseName: string, t = english): string {
    return place.databaseName === databaseName ? t("shared.madeOn", { serverName: place.serverName }) : t("shared.madeAsOn", { databaseName: place.databaseName, serverName: place.serverName });
}

/** The backups with their databases, newest first. A backup of a database not listed is left out. */
export function rowsOf(overview: SharedOverview): SharedRow[] {
    const databases = new Map(overview.databases.map((database) => [sharedKey(database), database]));
    return overview.backups
        .flatMap((backup) => {
            const database = databases.get(backup.databaseKey);
            return database ? [{ ...backup, database }] : [];
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What the actions name a backup by. */
export function backupRef(row: Pick<SharedRow, "sourceId" | "databaseName" | "id">): SharedBackupRef {
    return { sourceId: row.sourceId, databaseName: row.databaseName, backupId: row.id };
}

/** The other databases of the server a restore goes into that the tenant holds now, which it leaves alone. */
export function othersOnServer(databases: readonly SharedDatabase[], row: Pick<SharedRow, "database">): SharedDatabase[] {
    return databases.filter((database) => database.sourceId === row.database.sourceId && database.databaseName !== row.database.databaseName && !isFormer(database));
}

/** Who started a backup: the provider by its schedule, or someone of the tenant with Back up now. */
export function starterOf(row: Pick<SharedRow, "requestedBy" | "database">, t = english): { kind: "schedule" | "request"; label: string; who: string } {
    if (!row.requestedBy) return { kind: "schedule", label: t("job.schedule"), who: row.database.providerName };
    return { kind: "request", label: t("common.backUpNow"), who: row.requestedBy.name ?? t("shared.aRemovedAccount") };
}

/** The toast once a restore runs. */
export function restoreStarted(row: Pick<SharedRow, "database">, t = english): string {
    return t("shared.theRestoreOfStarted", { databaseName: row.database.databaseName });
}

/** Whether the tenant may start a backup of a database now: its provider allows it, the day has room and none runs. */
export function canBackUpNow(onDemand: SharedOnDemand | null): boolean {
    return onDemand !== null && onDemand.active === null && onDemand.usedToday < onDemand.perDay;
}

/** How many backups on demand are left today, like "2 of 3 left today". */
export function onDemandLine(onDemand: SharedOnDemand, t = english): string {
    if (onDemand.active) return onDemand.active.state === "running" ? t("shared.aBackupRunsNow") : t("shared.aBackupWaitsForItsTurn");
    const left = Math.max(0, onDemand.perDay - onDemand.usedToday);
    return left === 0 ? t("shared.allOfTodayUsedTheNext", { perDay: onDemand.perDay }) : t("common.ofLeftToday", { value: left, perDay: onDemand.perDay });
}
