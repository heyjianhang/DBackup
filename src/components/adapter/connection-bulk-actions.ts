import { english } from "@/i18n/translate";
import { Bell, BellOff, Eye, EyeOff, Plug, ShieldCheck, ShieldOff, Trash, Unplug } from "lucide-react";
import type { BulkAction, BulkTrash } from "@/components/ui/data-table";
import { requestBulk } from "@/lib/bulk-request";
import { isAirGapped } from "@/lib/core/air-gap";
import type { AdapterConfig } from "./types";
import { kindNames, type ConnectionKind } from "./connection-columns";
import { adapterTypeIcon } from "./connection-type-icon";
import { configBackupLock } from "./connection-row-rules";

const UPDATED = { verb: "update", verbPast: "updated", noun: "connection" };

function flags(config: AdapterConfig): { healthNotificationsDisabled?: boolean; isRestoreExcluded?: boolean; skipVerification?: boolean; airGapped?: boolean } {
    try {
        return config.metadata ? JSON.parse(config.metadata) : {};
    } catch {
        return {};
    }
}

/** How a connection shows in the confirmation and in the list of failures. */
const ITEM = {
    itemName: (config: AdapterConfig) => config.name,
    itemIcon: (config: AdapterConfig) => adapterTypeIcon(config.adapterId),
    itemDetail: (config: AdapterConfig) => kindNames.get(config.adapterId) ?? config.adapterId,
};

/**
 * Why a connection cannot be deleted yet, or null. Mirrors the refusal in `describeAdapterUsage`:
 * jobs using it as source, destination or directory source, and notification templates sending
 * through it. A job that only sends its own notifications through a channel does not hold it.
 * The server checks again, so a use added meanwhile still shows up in the failure list.
 */
export function deleteBlocker(config: AdapterConfig, t = english): string | null {
    // Another tenant shares it, so only that tenant deletes it.
    if (config.provided) return t("adapter.sharesItWithThisTenant", { providerName: config.provided.providerName });
    // Its customers name it in their jobs and templates, which they lose when sharing stops.
    if (config.share) return t("adapter.itIsSharedWithOtherTenants");
    const usedBy = config.overview?.usedBy;
    if (!usedBy) return null;
    const jobs = config.type === "notification" ? 0 : usedBy.jobs;
    const parts = [
        ...(jobs > 0 ? [t("adapter.job", { jobs, suffix: jobs === 1 ? "" : "s" })] : []),
        ...(usedBy.templates > 0 ? [t("adapter.notificationTemplate", { templates: usedBy.templates, suffix: usedBy.templates === 1 ? "" : "s" })] : []),
    ];
    return parts.length > 0 ? t("common.usedBy", { value: parts.join(t("common.and")) }) : null;
}

const run = (action: string) => (rows: AdapterConfig[], { permanently }: { permanently: boolean } = { permanently: false }) =>
    requestBulk("/api/adapters/bulk", { action, ids: rows.map((config) => config.id), ...(permanently ? { permanently } : {}) });

/**
 * A setting switched on many connections at once. It only shows while at least one selected
 * connection would change, so the menu never offers what is already so. A connection the setting
 * does not apply to is `ineligible`, left out and never sent.
 */
function settingOf(
    id: string,
    label: string,
    group: string,
    icon: BulkAction<AdapterConfig>["icon"],
    changes: (config: AdapterConfig) => boolean,
    ineligible?: (config: AdapterConfig) => string | null,
): BulkAction<AdapterConfig> {
    return {
        id,
        labels: UPDATED,
        label: () => label,
        group,
        placement: "menu",
        icon,
        ...ITEM,
        ...(ineligible ? { ineligible } : {}),
        isAvailable: (rows) => rows.some((config) => !ineligible?.(config) && changes(config)),
        run: run(id),
    };
}

/** An air-gapped destination sends no health alerts at all, so its form shows the switch off and locked. */
const noHealthAlerts = (config: AdapterConfig, t = english) => (isAirGapped(config) ? t("adapter.itIsAirGappedAndSends") : null);

/**
 * What a selection of connections can do together. Every list can delete, into Recently deleted
 * with `trash`. Databases, directory sources and destinations also switch their health check
 * notifications, databases whether they are restore targets, and destinations their integrity
 * checks and whether they are air-gapped, the switches of the Behavior part every adapter of the
 * kind has. Notification channels keep to deleting.
 */
export function connectionBulkActions(kind: ConnectionKind, canManage: boolean, trash: Omit<BulkTrash<AdapterConfig>, "permanentLine">, isPlatformAdmin = false, t = english): BulkAction<AdapterConfig>[] {
    if (!canManage) return [];
    // The destination of the configuration backup stays out of every change, unless a platform admin makes it.
    const locked = (config: AdapterConfig) => configBackupLock(config, isPlatformAdmin);
    const setting = (...[id, label, group, icon, changes, ineligible]: Parameters<typeof settingOf>) =>
        settingOf(id, label, group, icon, changes, (config) => locked(config) ?? ineligible?.(config) ?? null);

    const remove: BulkAction<AdapterConfig> = {
        id: "delete",
        labels: { verb: "delete", verbPast: "deleted", noun: "connection" },
        icon: Trash,
        variant: "destructive",
        ...ITEM,
        // Connections still in use are listed apart in the confirmation and never sent.
        ineligible: (config) => locked(config) ?? deleteBlocker(config, t),
        confirm: {
            title: (rows) => t("adapter.deleteConnection", { count: rows.length, suffix: rows.length === 1 ? "" : "s" }),
            confirmLabel: t("common.delete"),
        },
        trash: {
            ...trash,
            permanentLine: (rows) => (rows.length === 1
                ? t("adapter.itSkipsRecentlyDeletedWithThe")
                : t("adapter.theySkipRecentlyDeletedWithThe")),
        },
        run: run("delete"),
    };

    if (kind === "notification") return [remove];

    const healthAlerts = [
        setting("disable-health-alerts", t("adapter.turnOffNotifications"), t("adapter.healthCheckNotifications"), BellOff, (config) => !flags(config).healthNotificationsDisabled, (item) => noHealthAlerts(item, t)),
        setting("enable-health-alerts", t("adapter.turnOnNotifications"), t("adapter.healthCheckNotifications"), Bell, (config) => flags(config).healthNotificationsDisabled === true, (item) => noHealthAlerts(item, t)),
    ];
    if (kind === "source") return [remove, ...healthAlerts];
    if (kind === "destination") {
        return [
            remove,
            ...healthAlerts,
            setting("disable-integrity-checks", t("adapter.turnOffIntegrityChecks"), t("common.integrityChecks"), ShieldOff, (config) => !flags(config).skipVerification),
            setting("enable-integrity-checks", t("adapter.turnOnIntegrityChecks"), t("common.integrityChecks"), ShieldCheck, (config) => flags(config).skipVerification === true),
            setting("mark-air-gapped", t("adapter.markAsAirGapped"), t("adapter.airGapped"), Unplug, (config) => !flags(config).airGapped),
            setting("unmark-air-gapped", t("adapter.markAsNotAirGapped"), t("adapter.airGapped"), Plug, (config) => flags(config).airGapped === true),
        ];
    }

    return [
        remove,
        ...healthAlerts,
        setting("exclude-from-restore", t("adapter.excludeFromRestore"), t("restore.data"), EyeOff, (config) => !flags(config).isRestoreExcluded),
        setting("include-in-restore", t("adapter.includeInRestore"), t("restore.data"), Eye, (config) => flags(config).isRestoreExcluded === true),
    ];
}
