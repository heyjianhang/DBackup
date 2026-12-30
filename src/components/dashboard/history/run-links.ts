/**
 * Every link to a run opens its page, and names the page it came from, so the back arrow of the
 * run can say where it leads and go there like the Back of the browser.
 */

import { english, localized } from "@/i18n/translate";
export type RunOrigin = "history" | "overview" | "jobs" | "backups" | "explorer" | "connections" | "settings" | "restore" | "setup" | "apikeys" | "shared";

const localizedOrigins = localized<Record<RunOrigin, { label: string; href: string }>>((t) => ({
    history: { label: t("nav.history"), href: "/dashboard/history" },
    overview: { label: t("nav.overview"), href: "/dashboard" },
    jobs: { label: t("nav.jobs"), href: "/dashboard/jobs" },
    backups: { label: t("nav.backups"), href: "/dashboard/backups" },
    explorer: { label: t("nav.explorer"), href: "/dashboard/explorer" },
    connections: { label: t("nav.connections"), href: "/dashboard/connections" },
    settings: { label: t("common.systemTasks"), href: "/dashboard/settings?part=tasks" },
    restore: { label: t("nav.backups"), href: "/dashboard/backups" },
    setup: { label: t("nav.setup"), href: "/dashboard/setup" },
    apikeys: { label: t("common.apiKeys"), href: "/dashboard/users?tab=apikeys" },
    // The backups of the shared databases, in the list of every backup.
    shared: { label: t("nav.backups"), href: "/dashboard/backups?quick=shared" },
}));

export function runHref(id: string, from: RunOrigin = "history"): string {
    return `/dashboard/history/run?id=${encodeURIComponent(id)}&from=${from}`;
}

/** Where the back arrow of a run leads. A run opened from outside the app leads to the History list. */
export function originOf(from: string | null, t = english): { key: RunOrigin; label: string; href: string } {
    const key = from && from in localizedOrigins(t) ? from as RunOrigin : "history";
    return { key, ...localizedOrigins(t)[key] };
}
