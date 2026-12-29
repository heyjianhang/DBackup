import { english, localized } from "@/i18n/translate";
import { kindNames } from "@/components/adapter/connection-columns";
import { CONNECTION_TABS } from "@/components/adapter/connections-tabs";
import type { VaultConnection, VaultConnectionRole, VaultCredential, VaultKey } from "@/services/vault/vault-types";

/** "1 backup", "3 backups". */
export function count(value: number, noun: string, plural = `${noun}s`, t = english): string {
    return t.count(value, noun, plural);
}

const localizedRoles = localized<Record<VaultConnectionRole, string>>((t) => ({
    database: t("common.database"),
    source: t("job.directory"),
    destination: t("job.destination"),
    notification: t("history.notify"),
}));

const TABS: Record<VaultConnectionRole, string> = {
    database: CONNECTION_TABS.DATABASES,
    source: CONNECTION_TABS.DIRECTORY_SOURCES,
    destination: CONNECTION_TABS.DESTINATIONS,
    notification: CONNECTION_TABS.NOTIFICATIONS,
};

/** What a connection is and how it uses the profile, like "Destination · SFTP" or "Database · MySQL, its SSH server". */
export function connectionKind(connection: VaultConnection, t = english): string {
    const kind = `${localizedRoles(t)[connection.role]} · ${kindNames.get(connection.adapterId) ?? connection.adapterId}`;
    return connection.slot === "ssh" ? t("vault.itsSSHServer", { kind }) : kind;
}

/** The Connections page on the tab of the connection, with its details open. */
export function connectionHref(connection: Pick<VaultConnection, "id" | "role">): string {
    return `/dashboard/connections?tab=${TABS[connection.role]}&open=${encodeURIComponent(connection.id)}`;
}

/** The names of the first connections or jobs and how many more, like "SkyNas SMB, Photos share +3". */
export function namesOf(names: string[], shown = 2): { text: string; more: number } {
    return { text: names.slice(0, shown).join(", "), more: Math.max(0, names.length - shown) };
}

export type CredentialQuick = "all" | "used" | "unused";

export function matchesCredential(profile: VaultCredential, quick: CredentialQuick): boolean {
    if (quick === "used") return profile.usedBy.length > 0;
    if (quick === "unused") return profile.usedBy.length === 0;
    return true;
}

/** Why a profile cannot be deleted yet, or null. The server refuses it the same way. */
export function credentialBlocker(profile: VaultCredential, t = english): string | null {
    const used = profile.usedBy.length;
    return used > 0 ? t("vault.logInWithIt", { count: count(used, "connection", undefined, t), suffix: used === 1 ? "s" : "" }) : null;
}

export type KeyQuick = "all" | "used" | "kitless";

/** Why a key cannot be deleted yet, or null. The server refuses it the same way. */
export function keyBlocker(key: Pick<VaultKey, "jobs" | "configBackup">, t = english): string | null {
    const users = [...(key.jobs.length > 0 ? [count(key.jobs.length, "job", undefined, t)] : []), ...(key.configBackup ? [t("vault.theConfigBackupVaultFormat")] : [])];
    if (users.length === 0) return null;
    return t("vault.withIt", { value: users.join(t("common.and")), inflection: key.jobs.length > 1 || users.length > 1 ? "encrypt" : "encrypts" });
}

/** "3 jobs · 214 backups", what a key does in one line. */
export function keyUse(key: VaultKey, t = english): string {
    const parts = [
        ...(key.jobs.length > 0 ? [count(key.jobs.length, "job", undefined, t)] : []),
        ...(key.configBackup ? [t("vault.configBackup")] : []),
        count(key.backups, "backup", undefined, t),
    ];
    return parts.join(" · ");
}
