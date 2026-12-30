import { zhCN } from "date-fns/locale/zh-CN";
import { english, localized } from "@/i18n/translate";
import { formatDistanceToNowStrict } from "date-fns";
import { Archive, KeyRound, Play, SunMoon, User, Users, type LucideIcon } from "lucide-react";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import { kindNames } from "@/components/adapter/connection-columns";
import { databaseHref } from "@/components/dashboard/explorer/database-model";
import { runHref } from "@/components/dashboard/history/run-links";
import { localizedProfileParts } from "@/components/dashboard/profile/profile-parts";
import { localizedSettingsParts } from "@/components/dashboard/settings/settings-parts";
import { KIND_ICONS } from "@/components/dashboard/templates/template-cells";
import { localizedCredentialTypeInfo } from "@/components/settings/credential-types";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { CredentialType } from "@/lib/core/credentials";
import { STORAGE_ROLES } from "@/lib/core/storage-roles";
import { formatBytes } from "@/lib/utils";
import type { SearchHit, TemplateKind } from "@/services/search/search-types";
import { localizedAllNavItems } from "./nav-sections";

/** The groups of the search, in the order they show. */
export type SearchGroup = "recent" | "jobs" | "connections" | "databases" | "backups" | "runs" | "access" | "templates" | "vault" | "settings" | "pages" | "actions";

export const GROUP_ORDER: SearchGroup[] = ["recent", "jobs", "connections", "databases", "backups", "runs", "access", "templates", "vault", "settings", "pages", "actions"];

export const localizedGroupLabels = localized<Record<SearchGroup, string>>((t) => ({
    recent: t("layout.recent"),
    jobs: t("nav.jobs"),
    connections: t("nav.connections"),
    databases: t("common.databases"),
    backups: t("nav.backups"),
    runs: t("history.runs"),
    access: t("nav.users"),
    templates: t("nav.templates"),
    vault: t("nav.vault"),
    settings: t("nav.settings"),
    pages: t("layout.goTo"),
    actions: t("common.actions"),
}));
export const GROUP_LABELS = localizedGroupLabels(english);

/** The kinds the chips above the results narrow the search to, each shown to whoever may open one of its lists. */
export const localizedSearchChips = localized((t) => [
    { value: "all", label: t("history.all"), needsAny: [] },
    { value: "jobs", label: t("nav.jobs"), needsAny: [PERMISSIONS.JOBS.READ] },
    { value: "connections", label: t("nav.connections"), needsAny: [PERMISSIONS.SOURCES.VIEW, PERMISSIONS.DESTINATIONS.READ, PERMISSIONS.NOTIFICATIONS.READ] },
    { value: "databases", label: t("common.databases"), needsAny: [PERMISSIONS.SOURCES.VIEW] },
    { value: "backups", label: t("nav.backups"), needsAny: [PERMISSIONS.STORAGE.READ] },
    { value: "runs", label: t("history.runs"), needsAny: [PERMISSIONS.HISTORY.READ] },
    { value: "access", label: t("common.users"), needsAny: [PERMISSIONS.USERS.READ, PERMISSIONS.GROUPS.READ, PERMISSIONS.API_KEYS.READ] },
    { value: "templates", label: t("nav.templates"), needsAny: [PERMISSIONS.TEMPLATES.READ] },
    { value: "vault", label: t("nav.vault"), needsAny: [PERMISSIONS.VAULT.READ] },
    // Holds the own profile too, which everyone may open.
    { value: "settings", label: t("nav.settings"), needsAny: [] },
] as const satisfies readonly { value: "all" | SearchGroup; label: string; needsAny: readonly string[] }[]);
export const SEARCH_CHIPS = localizedSearchChips(english);

export type SearchChip = (typeof SEARCH_CHIPS)[number]["value"];

/** The chips of the kinds the viewer may see, so the search never hints at the others. */
export function visibleChips(can: (permission: string) => boolean, t = english) {
    return localizedSearchChips(t).filter((chip) => chip.needsAny.length === 0 || chip.needsAny.some(can));
}

export interface SearchItem {
    /** Unique in the list, also what cmdk selects. */
    key: string;
    group: SearchGroup;
    title: string;
    /** What it is, which stays true, like the schedule of a job. */
    sub: string;
    /** How it is now, like a job whose last run failed. A recent entry leaves it out, it would go stale. */
    state?: string | null;
    /** When it happened, shown as a time ago, so it stays right in a recent entry. */
    at?: string;
    /** What it is, on the right of the row. */
    kind: string;
    href?: string;
    /** Done in the page instead of opening one. */
    action?: "theme" | "run";
    jobId?: string;
    adapterId?: string | null;
    /** The icon by name, like `user` or `page:/dashboard/jobs`, so a recent entry keeps it in storage. */
    icon?: string;
    /** Every permission the page it opens needs, checked again for a recent entry. */
    needs?: readonly string[];
    /** The tenant of the record, which a platform admin in All tenants opens it in. */
    tenantId?: string;
    /**
     * Where a person was found, the tenant or `ALL_TENANTS`. An account belongs to no tenant, so a
     * person kept as a recent entry shows again only where the search found them, see `recentShows`.
     */
    seenIn?: string;
}

/** Whether the viewer may open what a row leads to, for a recent entry kept from before. */
export function mayOpen(item: SearchItem, can: (permission: string) => boolean): boolean {
    return (item.needs ?? []).every(can);
}

/**
 * Whether a recent entry shows where the search opens now, `here` being the tenant or
 * `ALL_TENANTS`. A person found in one tenant shows with name and email only in that tenant, never
 * in another and never one kept without where it was found.
 */
export function recentShows(item: SearchItem, here: string | null): boolean {
    if (item.icon !== "user") return true;
    return here !== null && item.seenIn === here;
}

/** The second line of a row: what it is, how it is now and when it happened. */
export function subLine(item: SearchItem, t = english): string {
    return [item.sub, item.state, item.at ? formatDistanceToNowStrict(new Date(item.at), { locale: t.locale === "zh-CN" ? zhCN : undefined, addSuffix: true }) : null].filter(Boolean).join(" · ");
}

const NAMED_ICONS: Record<string, LucideIcon> = { backups: Archive, user: User, group: Users, apiKey: KeyRound, key: KeyRound, theme: SunMoon, run: Play };
const localizedPageIcons = localized((t) => new Map<string, LucideIcon>(localizedAllNavItems(t).map((item) => [item.href, item.icon] as const)));
const TEMPLATE_ICONS: Record<TemplateKind, LucideIcon> = { retention: KIND_ICONS.retention, naming: KIND_ICONS.naming, schedules: KIND_ICONS.schedule, notifications: KIND_ICONS.notification, excludes: KIND_ICONS.exclude };

/** The icon a row shows when it has no logo of an adapter, the one of the tab or page it opens. */
export function iconOf(item: SearchItem, t = english): LucideIcon | undefined {
    if (!item.icon) return undefined;
    const at = item.icon.indexOf(":");
    const space = at < 0 ? item.icon : item.icon.slice(0, at);
    const id = item.icon.slice(at + 1);
    switch (space) {
        case "page": return localizedPageIcons(t).get(id);
        case "settings": return localizedSettingsParts(t).find((part) => part.id === id)?.icon;
        case "profile": return localizedProfileParts(t).find((part) => part.id === id)?.icon;
        case "template": return TEMPLATE_ICONS[id as TemplateKind];
        case "credential": return localizedCredentialTypeInfo(t)[id as CredentialType]?.icon;
        default: return NAMED_ICONS[space];
    }
}

const CONNECTION_TABS: Record<string, string> = { database: "databases", source: "directory-sources", destination: "destinations", notification: "notifications" };
const CONNECTION_NEEDS: Record<string, string> = { database: PERMISSIONS.SOURCES.VIEW, storage: PERMISSIONS.DESTINATIONS.READ, notification: PERMISSIONS.NOTIFICATIONS.READ };

function connectionRole(hit: Extract<SearchHit, { kind: "connection" }>): string {
    if (hit.type === "database") return "database";
    if (hit.type === "notification") return "notification";
    return hit.storageRole === STORAGE_ROLES.SOURCE ? "source" : "destination";
}

const localizedRoleWords = localized<Record<string, string>>((t) => ({ database: t("layout.databaseConnection"), source: t("job.directory"), destination: t("job.destination"), notification: t("common.channel") }));
const localizedStatusWords = localized<Record<string, string>>((t) => ({ OFFLINE: t("common.doesNotAnswer"), DEGRADED: t("common.failedItsLastCheck"), ONLINE: "answers", AWAY: t("common.airGappedNotConnectedRunStepsPane") }));
const localizedRunWords = localized<Record<string, string>>((t) => ({ Success: t("common.succeeded"), Failed: t("run.failed"), Partial: t("layout.missedACopy"), Running: t("run.running"), Pending: t("common.waiting"), Cancelled: t("run.cancelled") }));
const localizedTemplateWords = localized<Record<TemplateKind, string>>((t) => ({ retention: t("job.retention"), naming: t("layout.fileName"), schedules: t("job.preset"), notifications: t("common.notificationTemplate"), excludes: t("common.excludePatterns") }));

const count = (value: number, one: string, many: string, t = english) => t.count(value, one, many);
const link = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params).toString()}`;

/**
 * A hit of the server as a row of the search, with what opening it needs and the tenant of its
 * record. A person keeps `seenIn`, where the search ran, so it never shows as a recent entry elsewhere.
 */
export function hitItems(hit: SearchHit, seenIn?: string | null, t = english): SearchItem[] {
    const tenantId = "tenantId" in hit ? hit.tenantId : undefined;
    return rowsOf(hit, t).map((item) => {
        const withTenant = tenantId ? { ...item, tenantId } : item;
        return hit.kind === "user" && seenIn ? { ...withTenant, seenIn } : withTenant;
    });
}

/** The second line of a person: the group in the tenant, or in All tenants the tenants they work in. */
function personLine(hit: Extract<SearchHit, { kind: "user" }>, t = english): string {
    if (hit.tenants !== undefined) return `${hit.email} · ${hit.tenants === 0 ? t("common.noTenant") : count(hit.tenants, "tenant", "tenants", t)}`;
    return `${hit.email} · ${hit.group ?? t("common.noGroup")}`;
}

function rowsOf(hit: SearchHit, t = english): SearchItem[] {
    switch (hit.kind) {
        case "job": {
            const state = !hit.enabled ? "paused" : hit.lastStatus === "Failed" ? t("common.failedOnItsLastRun") : hit.lastStatus === "Partial" ? t("common.missedACopyOnItsLast") : null;
            return [{ key: `job:${hit.id}`, group: "jobs", title: hit.name, sub: describeSchedule(hit.schedule, t).text, state, kind: "Job", href: link("/dashboard/jobs", { job: hit.id }), adapterId: hit.adapterId, needs: [PERMISSIONS.JOBS.READ] }];
        }
        case "backups":
            return [{ key: `backups:${hit.jobId}`, group: "backups", title: t("layout.backupsOf", { name: hit.name }), sub: t("layout.everyBackupOfTheJobAt"), kind: "Backups", href: link("/dashboard/backups", { job: hit.jobId }), icon: "backups", needs: [PERMISSIONS.STORAGE.READ] }];
        case "connection": {
            const role = connectionRole(hit);
            return [{
                key: `connection:${hit.id}`,
                group: "connections",
                title: hit.name,
                sub: `${localizedRoleWords(t)[role]} · ${kindNames.get(hit.adapterId) ?? hit.adapterId}`,
                state: hit.type === "notification" ? null : localizedStatusWords(t)[hit.status],
                kind: "Connection",
                href: link("/dashboard/connections", { tab: CONNECTION_TABS[role], open: hit.id }),
                adapterId: hit.adapterId,
                needs: [CONNECTION_NEEDS[hit.type] ?? PERMISSIONS.DESTINATIONS.READ],
            }];
        }
        case "database":
            return [{
                key: `database:${hit.serverId}:${hit.name}`,
                group: "databases",
                title: hit.name,
                sub: [t("common.onDatabaseExplorer", { count: hit.serverName }), hit.sizeInBytes !== null ? formatBytes(hit.sizeInBytes, 1) : null].filter(Boolean).join(" · "),
                kind: "Database",
                href: databaseHref({ serverId: hit.serverId, kind: "database", name: hit.name }),
                adapterId: hit.adapterId,
                needs: [PERMISSIONS.SOURCES.VIEW],
            }];
        case "run":
            return [{ key: `run:${hit.id}`, group: "runs", title: t("layout.runOf", { name: hit.name }), sub: "", state: localizedRunWords(t)[hit.status] ?? hit.status, at: hit.startedAt, kind: "Run", href: runHref(hit.id), adapterId: hit.adapterId, needs: [PERMISSIONS.HISTORY.READ] }];
        case "user":
            // In All tenants (`tenants` set) an account of the whole instance, which Platform lists.
            return [hit.tenants !== undefined
                ? { key: `user:${hit.id}`, group: "access", title: hit.name, sub: personLine(hit, t), kind: "User", href: link("/dashboard/platform/users", { tab: "users", open: hit.id }), icon: "user", needs: [PERMISSIONS.PLATFORM.ACCOUNTS_READ] }
                : { key: `user:${hit.id}`, group: "access", title: hit.name, sub: personLine(hit, t), kind: "User", href: link("/dashboard/users", { tab: "users", open: hit.id }), icon: "user", needs: [PERMISSIONS.USERS.READ] }];
        case "group":
            return [{ key: `group:${hit.id}`, group: "access", title: hit.name, sub: count(hit.people, "person", "people", t), kind: "Group", href: link("/dashboard/users", { tab: "groups", open: hit.id }), icon: "group", needs: [PERMISSIONS.GROUPS.READ] }];
        case "apiKey":
            return [{
                key: `apikey:${hit.id}`,
                group: "access",
                title: hit.name,
                sub: `${hit.prefix}… · ${hit.owner}`,
                state: !hit.enabled ? "off" : hit.expired ? "expired" : null,
                kind: "API key",
                href: link("/dashboard/users", { tab: "apikeys", open: hit.id }),
                icon: "apiKey",
                needs: [PERMISSIONS.API_KEYS.READ],
            }];
        case "template": {
            const detail = hit.template === "schedules" && hit.detail ? describeSchedule(hit.detail, t).text : hit.detail;
            return [{
                key: `template:${hit.id}`,
                group: "templates",
                title: hit.name,
                sub: [localizedTemplateWords(t)[hit.template], detail].filter(Boolean).join(" · "),
                kind: "Template",
                href: link("/dashboard/templates", { tab: hit.template, open: hit.id }),
                icon: `template:${hit.template}`,
                needs: [PERMISSIONS.TEMPLATES.READ],
            }];
        }
        case "key":
            return [{
                key: `key:${hit.id}`,
                group: "vault",
                title: hit.name,
                sub: hit.jobs === 0 ? t("layout.encryptionKeyNoJobUses") : t("layout.encryptionKeyOf", { count: count(hit.jobs, "job", "jobs", t) }),
                kind: "Key",
                href: link("/dashboard/vault", { tab: "encryption", open: hit.id }),
                icon: "key",
                needs: [PERMISSIONS.VAULT.READ],
            }];
        case "credential":
            return [{
                key: `credential:${hit.id}`,
                group: "vault",
                title: hit.name,
                sub: localizedCredentialTypeInfo(t)[hit.type as CredentialType]?.title ?? hit.type,
                kind: "Credential",
                href: link("/dashboard/vault", { tab: "credentials", open: hit.id }),
                icon: `credential:${hit.type}`,
                needs: [PERMISSIONS.VAULT.READ, PERMISSIONS.CREDENTIALS.READ],
            }];
    }
}
