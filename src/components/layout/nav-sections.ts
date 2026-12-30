import { english, localized } from "@/i18n/translate";
import {
    Archive,
    Building2,
    CalendarClock,
    Database,
    History,
    LayoutDashboard,
    LayoutTemplate,
    Lock,
    Rocket,
    SearchCode,
    Settings,
    SlidersHorizontal,
    UserCog,
    Users,
    type LucideIcon,
} from "lucide-react";
import { PERMISSIONS } from "@/lib/auth/permissions";

/**
 * The sections of the sidebar as plain data and the rules of which show, so the sidebar, the
 * search of pages and the tests read the same list. With one tenant the sidebar is the one of
 * every install before tenants. With more, Administration is about the open tenant and a section
 * Platform below it holds what decides over every tenant, each entry for whoever holds its right
 * on the platform: a platform admin, or someone of a platform group that gives it.
 */

export interface NavItem {
    icon: LucideIcon;
    label: string;
    href: string;
    /** Any of them shows the entry. A platform admin sees every entry of the sections they get. */
    permission?: string | string[];
    quickSetupOnly?: boolean;
    /** Shows only in a tenant that has or may add a database connection. */
    needsDatabases?: boolean;
}

export interface NavGroup {
    label: string;
    items: NavItem[];
    /** The section Platform, the last one, below Administration. */
    platform?: boolean;
}

/** What decides the sections: the instance, the viewer and where they work. */
export interface NavState {
    /** How many tenants the instance has, also the ones the viewer may not open. */
    tenantCount: number;
    isPlatformAdmin: boolean;
    /** A platform admin looks at every tenant at once. */
    allTenants?: boolean;
    showQuickSetup?: boolean;
    /**
     * Whether the tenant has or may add a database connection. A customer whose databases another
     * tenant backs up and who adds none has nothing for the Database Explorer to read.
     */
    ownDatabases?: boolean;
}

const P = PERMISSIONS;

export const localizedOverview = localized<NavItem>((t) => ({ icon: LayoutDashboard, label: t("nav.overview"), href: "/dashboard" }));
export const OVERVIEW = localizedOverview(english);
export const localizedQuickSetup = localized<NavItem>((t) => ({ icon: Rocket, label: t("nav.setup"), href: "/dashboard/setup", permission: [P.SOURCES.WRITE, P.DESTINATIONS.WRITE, P.JOBS.WRITE], quickSetupOnly: true }));
export const QUICK_SETUP = localizedQuickSetup(english);

// Databases, storage in either role, and notification channels all live under one entry, they
// are the same kind of thing (something DBackup connects to) and only differ in what they connect to.
const localizedConnections = localized<NavItem>((t) => ({ icon: Database, label: t("nav.connections"), href: "/dashboard/connections", permission: [P.SOURCES.VIEW, P.DESTINATIONS.READ, P.NOTIFICATIONS.READ] }));
const localizedJobs = localized<NavItem>((t) => ({ icon: CalendarClock, label: t("nav.jobs"), href: "/dashboard/jobs", permission: P.JOBS.READ }));
// What the jobs made, beside the jobs: every backup and where it lies.
const localizedBackups = localized<NavItem>((t) => ({ icon: Archive, label: t("nav.backups"), href: "/dashboard/backups", permission: P.STORAGE.READ }));

const localizedExplorer = localized<NavItem>((t) => ({ icon: SearchCode, label: t("nav.explorer"), href: "/dashboard/explorer", permission: P.SOURCES.VIEW, needsDatabases: true }));
const localizedHistory = localized<NavItem>((t) => ({ icon: History, label: t("nav.history"), href: "/dashboard/history", permission: P.HISTORY.READ }));

const localizedVault = localized<NavItem>((t) => ({ icon: Lock, label: t("nav.vault"), href: "/dashboard/vault", permission: P.VAULT.READ }));
const localizedTemplates = localized<NavItem>((t) => ({ icon: LayoutTemplate, label: t("nav.templates"), href: "/dashboard/templates", permission: P.TEMPLATES.READ }));
const localizedUsers = localized<NavItem>((t) => ({ icon: Users, label: t("nav.users"), href: "/dashboard/users", permission: [P.USERS.READ, P.GROUPS.READ, P.AUDIT.READ, P.API_KEYS.READ] }));
/** With one tenant the sign-in providers are a tab of Users & Groups, which the settings of the instance show too. */
const localizedUsersWithSignIn = localized<NavItem>((t) => ({ ...localizedUsers(t), permission: [P.USERS.READ, P.GROUPS.READ, P.AUDIT.READ, P.API_KEYS.READ, P.PLATFORM.SIGN_IN_READ, P.SETTINGS.READ] }));
/** With one tenant Settings is the Settings of the instance, as before tenants, with Recently deleted among its parts. */
const localizedSettings = localized<NavItem>((t) => ({ icon: Settings, label: t("nav.settings"), href: "/dashboard/settings", permission: P.SETTINGS.READ }));
/** With several, Settings under Administration is the one of the open tenant: its name, logo, notifications and Recently deleted. */
const localizedTenantSettings = localized<NavItem>((t) => ({ icon: Settings, label: t("nav.settings"), href: "/dashboard/settings", permission: P.TENANT_SETTINGS.READ }));

export const localizedPlatformTenants = localized<NavItem>((t) => ({ icon: Building2, label: t("common.tenants"), href: "/dashboard/platform/tenants", permission: P.PLATFORM.TENANTS_READ }));
export const PLATFORM_TENANTS = localizedPlatformTenants(english);
// The accounts and platform groups, and the sign-in providers on a tab of their own, which the
// settings of the instance show too.
export const localizedPlatformUsers = localized<NavItem>((t) => ({ icon: UserCog, label: t("nav.users"), href: "/dashboard/platform/users", permission: [P.PLATFORM.ACCOUNTS_READ, P.PLATFORM.SIGN_IN_READ, P.SETTINGS.READ] }));
export const PLATFORM_USERS = localizedPlatformUsers(english);
// The settings of the instance, from a platform group or the group in the home tenant.
export const localizedPlatformSettings = localized<NavItem>((t) => ({ icon: SlidersHorizontal, label: t("nav.settings"), href: "/dashboard/platform/settings", permission: P.SETTINGS.READ }));
export const PLATFORM_SETTINGS = localizedPlatformSettings(english);

export const localizedPlatformLabel = localized((t) => t("common.platform"));
export const PLATFORM_LABEL = localizedPlatformLabel(english);

/** Every section that can show, before the rules leave some out. */
function allSections(several: boolean, t = english): NavGroup[] {
    return [
        { label: t("common.general"), items: [localizedOverview(t), localizedQuickSetup(t)] },
        { label: t("backup.result"), items: [localizedConnections(t), localizedJobs(t), localizedBackups(t)] },
        { label: t("layout.explorer"), items: [localizedExplorer(t), localizedHistory(t)] },
        { label: t("layout.administration"), items: [localizedVault(t), localizedTemplates(t), several ? localizedUsers(t) : localizedUsersWithSignIn(t), several ? localizedTenantSettings(t) : localizedSettings(t)] },
        ...(several ? [{ label: localizedPlatformLabel(t), items: [localizedPlatformTenants(t), localizedPlatformUsers(t), localizedPlatformSettings(t)], platform: true }] : []),
    ];
}

/** Every page the sidebar can lead to, for the icons of the search. */
export const localizedAllNavItems = localized<NavItem[]>((t) => [...new Map([...allSections(false, t), ...allSections(true, t)].flatMap((group) => group.items).map((item) => [`${item.href}|${item.label}`, item])).values()]);
export const ALL_NAV_ITEMS = localizedAllNavItems(english);

/** Whether the instance has more than one tenant, which brings the section Platform and the tenant settings. */
export const hasSeveralTenants = (tenantCount: number) => tenantCount > 1;

/**
 * The sections the viewer sees, each with the entries they may open by `can`. Platform shows with
 * more than one tenant, in every view, once any of its entries does: everything of it to a platform
 * admin, to someone of a platform group the entries its rights on the platform open, and Settings to
 * whoever holds the settings of the instance through the group in the home tenant. A customer never
 * gets it, since those rights never come from a group of a tenant.
 */
export function navSections(state: NavState, can: (permission: string) => boolean, t = english): NavGroup[] {
    const several = hasSeveralTenants(state.tenantCount);
    const mayOpen = (item: NavItem) => {
        if (item.quickSetupOnly && !state.showQuickSetup) return false;
        if (item.needsDatabases && state.ownDatabases === false) return false;
        if (!item.permission || state.isPlatformAdmin) return true;
        const needs = Array.isArray(item.permission) ? item.permission : [item.permission];
        return needs.some(can);
    };
    return allSections(several, t)
        .map((group) => ({ ...group, items: group.items.filter(mayOpen) }))
        .filter((group) => group.items.length > 0);
}

/** Overview is the index route and only matches exactly. Every other entry also owns its sub-pages. */
export function isActiveRoute(pathname: string, href: string): boolean {
    if (href === "/dashboard") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
}
