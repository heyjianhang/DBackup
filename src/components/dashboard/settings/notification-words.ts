import { english, localized } from "@/i18n/translate";
import { Activity, ArrowUpCircle, FileCheck2, HardDrive, LogIn, RotateCcw, Settings2, type LucideIcon } from "lucide-react";
import type { NotificationEventRow } from "@/services/notifications/notification-settings-service";

/** What each kind of event is called beside its name, and its icon. */
export const localizedAreas = localized<Record<NotificationEventRow["category"], { label: string; icon: LucideIcon }>>((t) => ({
    auth: { label: t("common.signIn"), icon: LogIn },
    restore: { label: t("restore.data"), icon: RotateCcw },
    storage: { label: t("settings.storage"), icon: HardDrive },
    health: { label: t("settings.health"), icon: Activity },
    backup: { label: t("nav.backups"), icon: FileCheck2 },
    updates: { label: t("settings.updates"), icon: ArrowUpCircle },
    system: { label: t("common.systemSection"), icon: Settings2 },
}));
export const AREAS = localizedAreas(english);

/** The intervals a reminder offers, in hours. */
export const REMINDER_CHOICES = [6, 12, 24, 48, 168] as const;

/** "every 6 hours", "every day", "every 7 days". */
export function everyText(hours: number, t = english): string {
    if (hours === 24) return t("settings.everyDay");
    if (hours % 24 === 0) return t("settings.everyDays", { value: hours / 24 });
    return hours === 1 ? t("common.everyHourNotificationWords") : t("settings.everyHours", { hours });
}

/** The reminder of an event as its row says it, "-" for an event without reminders. */
export function reminderText(event: Pick<NotificationEventRow, "supportsReminder" | "reminderHours" | "defaultReminderHours">, t = english): string {
    if (!event.supportsReminder) return "-";
    if (event.reminderHours === 0) return t("common.off");
    const hours = event.reminderHours ?? event.defaultReminderHours;
    return hours ? everyText(hours, t) : "-";
}

/** The channels an event goes to now: its own, or the default ones. */
export function channelsOf(event: Pick<NotificationEventRow, "channels">, defaults: string[], known: Set<string>): string[] {
    return (event.channels ?? defaults).filter((id) => known.has(id));
}
