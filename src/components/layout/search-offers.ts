import { english } from "@/i18n/translate";
import { profileIndex } from "@/components/dashboard/profile/profile-index";
import { localizedProfileParts, type ProfilePartId } from "@/components/dashboard/profile/profile-parts";
import { matchesTerms, searchSettings, settingsIndex, wordsOf } from "@/components/dashboard/settings/settings-index";
import { localizedSettingsParts, isTenantPart } from "@/components/dashboard/settings/settings-parts";
import { localizedTenantSettingsPartIds, tenantPartOf, tenantSettingsIndex, type TenantSettingsPartId } from "@/components/dashboard/tenant-settings/tenant-settings-parts";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { SearchHit } from "@/services/search/search-types";
import { hasSeveralTenants, navSections } from "./nav-sections";
import type { SearchItem } from "./search-items";

/** What the pages the search offers depend on beside the permissions: the instance and the viewer. */
export interface SearchView {
    /** How many tenants the instance has. With more than one the settings split into the tenant's and the platform's. */
    tenantCount?: number;
    isPlatformAdmin?: boolean;
    allTenants?: boolean;
    /** May read the settings of the open tenant. */
    canTenantSettings?: boolean;
    /** Whether the sidebar offers Quick Setup. Left out, the search does not. */
    showQuickSetup?: boolean;
    /** Whether the open tenant has or may add a database connection, which the Database Explorer needs. */
    ownDatabases?: boolean;
}

/**
 * What the search offers without asking the server: the pages of the sidebar, the parts and
 * settings of Settings and of the profile, and the actions. Each only for whoever may open it.
 */

function matches(text: string, query: string): boolean {
    return matchesTerms(text, wordsOf(query));
}

/**
 * The pages of the sidebar the viewer may open, all while the search is empty, by the same rules as
 * the sidebar, so neither offers a page the other hides. The pages of Platform say so.
 */
export function pageItems(query: string, can: (permission: string) => boolean, view: SearchView = {}, t = english): SearchItem[] {
    const sections = navSections({
        tenantCount: view.tenantCount ?? 1,
        isPlatformAdmin: view.isPlatformAdmin ?? false,
        allTenants: view.allTenants,
        showQuickSetup: view.showQuickSetup,
        ownDatabases: view.ownDatabases,
    }, can, t);
    const pages = sections.flatMap((group) => group.items.map((item) => ({ item, platform: group.platform === true })));
    const all: SearchItem[] = [
        ...pages.map(({ item, platform }): SearchItem => ({
            key: `page:${item.href}`,
            group: "pages",
            title: item.label,
            sub: platform ? t("layout.platformPage") : t("common.page"),
            kind: "Page",
            href: item.href,
            icon: `page:${item.href}`,
        })),
        { key: "page:/dashboard/profile", group: "pages", title: t("common.profile"), sub: t("layout.yourAccountSignInAndThe"), kind: "Page", href: "/dashboard/profile", icon: "profile:account" },
    ];
    return query.trim() ? all.filter((item) => matches(item.title, query)) : all;
}

/**
 * The settings of the open tenant whose words the search starts. Only with more than one tenant
 * and never in All tenants, which has no tenant open.
 */
function tenantSettingItems(query: string, t = english): SearchItem[] {
    return searchSettings<TenantSettingsPartId>(tenantSettingsIndex(t), query, localizedTenantSettingsPartIds(t)).hits.map((hit): SearchItem => ({
        key: `tenant-setting:${hit.id}`,
        group: "settings",
        title: hit.label,
        sub: hit.id === hit.part ? t("common.tenantSettings") : t("layout.tenantSettings", { value: tenantPartOf(hit.part, t).label }),
        kind: "Setting",
        href: `/dashboard/settings?part=${hit.part}`,
        icon: "page:/dashboard/settings",
        needs: [PERMISSIONS.TENANT_SETTINGS.READ],
    }));
}

/**
 * The parts and settings of Settings and of the profile whose words the search starts. With more
 * than one tenant the settings of the instance are the platform's, beside the ones of the tenant,
 * which hold Recently deleted. With one it is a part of Settings for whoever may read the tenant
 * settings too.
 */
export function settingItems(query: string, canSettings: boolean, view: SearchView = {}, t = english): SearchItem[] {
    if (!query.trim()) return [];
    const several = hasSeveralTenants(view.tenantCount ?? 1);
    const where = several ? t("common.platformSettings") : t("nav.settings");
    const partLabel = new Map<string, string>(localizedSettingsParts(t).map((part) => [part.id, part.label] as const));
    const settings = canSettings
        ? searchSettings(settingsIndex([], [], !several && view.canTenantSettings === true, t), query).hits.map((hit): SearchItem => ({
            key: `setting:${hit.id}`,
            group: "settings",
            title: hit.label,
            sub: hit.id === hit.part ? where : `${where} › ${partLabel.get(hit.part) ?? hit.part}`,
            kind: "Setting",
            href: `${several ? "/dashboard/platform/settings" : "/dashboard/settings"}?part=${hit.part}`,
            icon: `settings:${hit.part}`,
            needs: isTenantPart(hit.part, t) ? [PERMISSIONS.SETTINGS.READ, PERMISSIONS.TENANT_SETTINGS.READ] : [PERMISSIONS.SETTINGS.READ],
        }))
        : [];
    const tenant = several && !view.allTenants && view.canTenantSettings ? tenantSettingItems(query, t) : [];
    const profileLabel = new Map(localizedProfileParts(t).map((part) => [part.id, part.label] as const));
    const profile = searchSettings<ProfilePartId>(profileIndex(t), query, localizedProfileParts(t).map((part) => part.id)).hits.map((hit): SearchItem => ({
        key: `profile:${hit.id}`,
        group: "settings",
        title: hit.label,
        sub: hit.id === hit.part ? t("common.profile") : t("layout.profile", { value: profileLabel.get(hit.part) ?? hit.part }),
        kind: "Profile",
        href: `/dashboard/profile?part=${hit.part}`,
        icon: `profile:${hit.part}`,
    }));
    return [...tenant, ...settings, ...profile].slice(0, 6);
}

/** What the search can do instead of open: switch the theme, and start a job it found for someone who may. */
export function actionItems(query: string, hits: SearchHit[], can: (permission: string) => boolean, t = english): SearchItem[] {
    const theme: SearchItem = { key: "action:theme", group: "actions", title: t("layout.switchTheTheme"), sub: t("layout.lightOrDarkForThisBrowser"), kind: "Action", action: "theme", icon: "theme" };
    const run = can(PERMISSIONS.JOBS.EXECUTE)
        ? hits.flatMap((hit): SearchItem[] => (hit.kind === "job" && hit.enabled ? [{
            key: `action:run:${hit.id}`,
            group: "actions",
            title: t("common.runNow", { name: hit.name }),
            sub: t("layout.startsTheJobLikeRunNow"),
            kind: "Action",
            action: "run",
            jobId: hit.id,
            icon: "run",
        }] : [])).slice(0, 2)
        : [];
    const themeHit = !query.trim() || matches("switch the theme light dark", query) ? [theme] : [];
    return [...run, ...themeHit];
}
