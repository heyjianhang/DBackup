/**
 * The pages of what belongs to one tenant, like the Vault, which All tenants cannot show. Their
 * entry in the sidebar asks for the tenant first, and an address of one opened in All tenants asks
 * the same on the page.
 */
import { english, localized } from "@/i18n/translate";
export interface OneTenantPage {
    path: string;
    /** The title of the pick, the name of the page. */
    title: string;
    /** Why it asks, one line under the title. */
    description: string;
}

export const localizedOneTenantPages = localized<readonly OneTenantPage[]>((t) => [
    { path: "/dashboard/setup", title: t("nav.setup"), description: t("tenant.itSetsUpTheBackupsOf") },
    { path: "/dashboard/vault", title: t("nav.vault"), description: t("tenant.theKeysAndLoginsBelongTo") },
    { path: "/dashboard/templates", title: t("nav.templates"), description: t("tenant.everyTenantHasTemplatesOfIts") },
    { path: "/dashboard/users", title: t("nav.users"), description: t("tenant.membersGroupsAPIKeysAndThe") },
    { path: "/dashboard/settings", title: t("nav.settings"), description: t("tenant.theNameTheLogoTheNotifications") },
]);
export const ONE_TENANT_PAGES = localizedOneTenantPages(english);

/** The page of one tenant at an address, its sub-pages included, null for any other. */
export function oneTenantPage(href: string, t = english): OneTenantPage | null {
    const path = new URL(href, "http://dbackup.invalid").pathname;
    return localizedOneTenantPages(t).find((page) => path === page.path || path.startsWith(`${page.path}/`)) ?? null;
}
