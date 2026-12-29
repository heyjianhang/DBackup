import { english, localized } from "@/i18n/translate";
import type { NotificationLogFacets, NotificationStats } from "@/services/notifications/notification-log-service";

/** One notification of the log as the History page reads it from `/api/notification-logs`. */
export interface NotificationLogRow {
    id: string;
    eventType: string;
    channelId?: string | null;
    channelName: string;
    adapterId: string;
    status: "Success" | "Failed";
    title: string;
    message: string;
    fields?: string | null;
    color?: string | null;
    renderedHtml?: string | null;
    renderedPayload?: string | null;
    error?: string | null;
    executionId?: string | null;
    sentAt: string;
    /** The tenant of the entry, which All tenants shows and filters by. */
    tenantId?: string;
}

export interface NotificationPage {
    rows: NotificationLogRow[];
    total: number;
    facets?: NotificationLogFacets;
    stats?: NotificationStats;
    options?: { channels: { name: string; adapterId: string }[]; events: string[] };
}

/** The events of DBackup in words, for the rows and the Event filter. */
export const localizedEventLabels = localized<Record<string, string>>((t) => ({
    backup_success: t("history.backupDone"),
    backup_partial: t("history.backupPartial"),
    backup_failure: t("history.backupFailed"),
    restore_complete: t("history.restoreDone"),
    restore_failure: t("history.restoreFailed"),
    user_login: t("history.userLogin"),
    user_created: t("history.userCreated"),
    config_backup: t("common.configBackup"),
    system_error: t("history.systemError"),
    storage_usage_spike: t("history.storageSpike"),
    storage_limit_warning: t("common.storageLimit"),
    storage_missing_backup: t("common.missingBackup"),
    airgap_skipped: t("history.airGappedSkipped"),
    update_available: t("history.updateAvailable"),
    integrity_check_failure: t("history.integrityCheckFailed"),
    connection_offline: t("history.connectionOffline"),
    connection_online: t("history.connectionOnline"),
    db_version_changed: t("history.versionChanged"),
}));
export const EVENT_LABELS = localizedEventLabels(english);

export function eventLabel(eventType: string, t = english): string {
    return localizedEventLabels(t)[eventType] ?? eventType.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

/** The channels on the Connections page. */
export const CHANNELS_HREF = "/dashboard/connections?tab=notifications";

/** The channel of an entry on the Connections page, with its details open while it still exists. */
export function channelHref(entry: Pick<NotificationLogRow, "channelId">): string {
    return entry.channelId ? `${CHANNELS_HREF}&open=${encodeURIComponent(entry.channelId)}` : CHANNELS_HREF;
}
