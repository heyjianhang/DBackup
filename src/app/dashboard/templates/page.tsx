import { getTranslations } from "@/i18n/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PickTenantPage } from "@/components/tenant/tenant-pick";
import { TemplatesClient } from "@/components/dashboard/templates/templates-client";
import { TEMPLATE_TABLE_IDS } from "@/components/dashboard/templates/template-tables";
import { getViewer, getUserPermissions } from "@/lib/auth/access-control";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getTablePreferences } from "@/services/user/preference-service";

/** The name of the browser tab, which the root layout ends with the name of the instance. */
export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations();
    return { title: t("nav.templates") };
}

/**
 * The Templates page: retention policies, file names, schedule presets, notifications and exclude
 * patterns. The lists load in the browser, the page only resolves who may do what.
 */
export default async function TemplatesPage() {
    const t = await getTranslations();
    const [permissions, user] = await Promise.all([getUserPermissions(), getViewer()]);
    // The login lives on the root page, there is no /login.
    if (!user) redirect("/");
    if (!permissions.includes(PERMISSIONS.TEMPLATES.READ)) redirect("/dashboard");
    // Every tenant has templates of its own, so All tenants asks which first.
    if (user.allTenants) {
        return <PickTenantPage href="/dashboard/templates" />;
    }

    const layouts = await getTablePreferences(user.id, Object.values(TEMPLATE_TABLE_IDS));

    return (
        <div className="space-y-4 md:space-y-6">
            {/* The header bar already names the page in its breadcrumb. */}
            <h1 className="sr-only">{t("nav.templates")}</h1>
            <Suspense fallback={null}>
                <TemplatesClient layouts={layouts} canManage={permissions.includes(PERMISSIONS.TEMPLATES.WRITE)} />
            </Suspense>
        </div>
    );
}
