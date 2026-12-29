import { english } from "@/i18n/translate";
import { LEVEL_NAMES } from "@/lib/auth/password-policy";
import { formatBytes } from "@/lib/utils";
import type { SettingsModel } from "@/services/system/settings-types";
import type { SettingsPartId } from "./settings-parts";

/** The state a part shows beside its name in the navigation, like how long the certificate has left. */
export interface PartState {
    text: string;
    /** A state that needs a look, as a dot in its color. */
    tone?: "warning" | "destructive";
}

/** When the certificate starts to warn, like the part itself. */
export const CERTIFICATE_WARN_DAYS = 30;

function certificateState(certificate: SettingsModel["certificate"], t = english): PartState | null {
    if (!certificate || certificate.error) return { text: t("settings.unreadable"), tone: "warning" };
    if (!certificate.isHttpsEnabled) return { text: t("common.off") };
    if (!certificate.exists) return { text: t("settings.noCertificate"), tone: "warning" };
    if (certificate.expired) return { text: t("common.expired"), tone: "destructive" };
    if (certificate.daysRemaining <= CERTIFICATE_WARN_DAYS) {
        return { text: certificate.daysRemaining === 1 ? t("common.1Day") : certificate.daysRemaining < 1 ? t("common.todayAssignmentTimeline") : t("common.days", { days: certificate.daysRemaining }), tone: "warning" };
    }
    return null;
}

function configBackupState({ settings, lastRun }: SettingsModel["configBackup"], t = english): PartState | null {
    if (!settings.enabled) return { text: t("common.off"), tone: "warning" };
    if (lastRun && !lastRun.ok) return { text: t("run.failed"), tone: "warning" };
    return null;
}

/** How many events are on, or in amber how many of them go nowhere. */
function notificationState({ events, channels, defaultChannels }: SettingsModel["notifications"], t = english): PartState {
    const known = new Set(channels.map((channel) => channel.id));
    const nowhere = events.filter((event) => event.enabled && (event.channels ?? defaultChannels).every((id) => !known.has(id))).length;
    if (nowhere > 0) return { text: nowhere === 1 ? t("common.1GoesNowhere") : t("common.goNowhere", { nowhere }), tone: "warning" };
    return { text: t("common.ofSharedServerActions", { backups: events.filter((event) => event.enabled).length, namesFor: events.length }) };
}

/** The state of every part that has one. */
export function partStates(model: SettingsModel, t = english): Partial<Record<SettingsPartId, PartState>> {
    const problems = model.tasks.filter((task) => task.lastRun && !task.lastRun.ok).length;
    const states: Partial<Record<SettingsPartId, PartState | null>> = {
        tasks: problems > 0 ? { text: problems === 1 ? t("settings.1Problem") : t("settings.problems", { problems }), tone: "warning" } : { text: String(model.tasks.length) },
        notifications: notificationState(model.notifications, t),
        database: model.database ? { text: formatBytes(model.database.totalBytes, 0) } : null,
        "config-backup": configBackupState(model.configBackup, t),
        "recently-deleted": model.trash && model.trash.rows.length > 0 ? { text: String(model.trash.rows.length) } : null,
        passwords: { text: t.schema(LEVEL_NAMES[model.passwords.level]) },
        https: certificateState(model.certificate, t),
    };
    return Object.fromEntries(Object.entries(states).filter(([, state]) => state)) as Partial<Record<SettingsPartId, PartState>>;
}
