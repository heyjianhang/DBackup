"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { CircleDashed, Download, Eye, KeyRound, Lock, LockKeyhole, Package, PackageX, Plug, TriangleAlert } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { localizedCredentialTypeInfo } from "@/components/settings/credential-types";
import type { VaultCredentialsModel, VaultKeysModel } from "@/services/vault/vault-types";
import { count, namesOf } from "./vault-format";

/** "Offsite S3 and 2 more". */
function listed(names: string[], t = english): string {
    const { text, more } = namesOf(names, 1);
    return more > 0 ? t("common.andMore", { shown: text, value: more }) : text;
}

/** The numbers above the credential profiles. */
export function CredentialsStrip({ model }: { model: VaultCredentialsModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const attention = model?.profiles.filter((profile) => profile.attention) ?? [];
    return (
        <ExplorerStrip joined
            cells={[
                {
                    label: t("vault.profiles"),
                    icon: LockKeyhole,
                    value: stats ? stats.profiles.toLocaleString() : "-",
                    extra: stats?.topKind ? t("vault.most", { count: count(stats.kinds, "kind", undefined, t), value: localizedCredentialTypeInfo(t)[stats.topKind].title }) : t("common.noneYetConnectionStrip"),
                },
                { label: t("common.inUse"), icon: Plug, value: stats ? stats.inUse.toLocaleString() : "-", extra: stats ? t("common.by", { providerName: count(stats.connections, "connection", undefined, t) }) : " " },
                { label: t("common.unused"), icon: CircleDashed, value: stats ? stats.unused.toLocaleString() : "-", extra: t("vault.noConnectionLogsInWithThem") },
                {
                    label: t("common.needALook"),
                    icon: TriangleAlert,
                    value: model ? attention.length.toLocaleString() : "-",
                    tone: attention.length > 0 ? "warning" : undefined,
                    extra: attention.length > 0 ? listed(attention.map((profile) => profile.name), t) : t("vault.everyProfileCanLogIn"),
                },
                {
                    label: t("vault.revealed"),
                    icon: Eye,
                    value: stats ? stats.revealed.toLocaleString() : "-",
                    extra: stats?.lastReveal
                        ? <>{t("vault.in30DaysTheLast")} <RelativeTime date={stats.lastReveal.at} />{stats.lastReveal.by && t("common.byApiKeyDetails", { by: stats.lastReveal.by })}</>
                        : t("vault.noSecretShownIn30Days"),
                },
            ]}
        />
    );
}

/** The numbers above the encryption keys. */
export function KeysStrip({ model }: { model: VaultKeysModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const configBackup = model?.keys.some((key) => key.configBackup) ?? false;
    const users = stats ? [...(stats.jobs > 0 ? [count(stats.jobs, "job", undefined, t)] : []), ...(configBackup ? [t("vault.theConfigBackupVaultFormat")] : [])] : [];
    const clear = stats ? stats.backups - stats.encrypted : 0;
    return (
        <ExplorerStrip joined
            cells={[
                {
                    label: t("common.keys"),
                    icon: KeyRound,
                    value: stats ? stats.keys.toLocaleString() : "-",
                    extra: users.length > 0 ? t("vault.inUseBy", { keysInUse: stats?.keysInUse, value: users.join(t("common.and")) }) : t("vault.noJobEncryptsYet"),
                },
                {
                    label: t("vault.encryptedBackups"),
                    icon: Lock,
                    value: stats ? stats.encrypted.toLocaleString() : "-",
                    extra: stats && stats.backups > 0 ? t("vault.ofInTheClear", { backups: stats.backups.toLocaleString(), clear: clear.toLocaleString() }) : t("vault.noBackupsListedYet"),
                },
                {
                    label: t("vault.missingKey"),
                    icon: PackageX,
                    value: stats ? stats.missing.count.toLocaleString() : "-",
                    tone: stats && stats.missing.count > 0 ? "warning" : undefined,
                    extra: stats && stats.missing.count > 0
                        ? t("vault.theVaultLacks", { detail: stats.missing.count === 1 ? t("vault.backupNames") : t("vault.backupsName"), detail2: stats.missing.keys === 1 ? t("vault.aKey") : t("common.keysDatabaseColumns", { compactCount: stats.missing.keys }) })
                        : t("vault.everyBackupHasItsKey"),
                },
                {
                    label: t("vault.neverInAKit"),
                    icon: Package,
                    value: stats ? stats.neverInKit.length.toLocaleString() : "-",
                    tone: stats && stats.neverInKit.length > 0 ? "warning" : undefined,
                    extra: stats && stats.neverInKit.length > 0 ? listed(stats.neverInKit, t) : t("vault.everyKeyIsInAKit"),
                },
                {
                    label: t("vault.lastKit"),
                    icon: Download,
                    value: stats?.lastKit ? <RelativeTime date={stats.lastKit.at} /> : "-",
                    extra: stats?.lastKit
                        ? [stats.lastKit.by && t("common.by", { providerName: stats.lastKit.by }), stats.lastKit.keys && t("vault.with", { count: count(stats.lastKit.keys, "key", undefined, t) })].filter(Boolean).join(", ") || t("vault.downloaded")
                        : t("vault.noKitDownloadedYet"),
                },
            ]}
        />
    );
}
