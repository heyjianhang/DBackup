import { permissionSentences } from "@/i18n/access";
import { getTranslations } from "@/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer, getUserPermissions } from "@/lib/auth/access-control";
import { ProfileClient } from "@/components/dashboard/profile/profile-client";
import { getProfileModel } from "@/services/user/profile-model";

/** The name of the browser tab, which the root layout ends with the name of the instance. */
export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations();
    return { title: t("common.profile") };
}

export default async function ProfilePage() {
    const t = await getTranslations();
    const [permissions, user] = await Promise.all([getUserPermissions(), getViewer()]);
    if (!user) {
        redirect("/");
    }

    const model = await getProfileModel(
        user.id,
        { permissions, isPlatformAdmin: user.isPlatformAdmin, tenantId: user.tenantId, allTenants: user.allTenants },
        { describe: (summary) => permissionSentences(summary, t), allTenantsNote: t("access.singleTenantAdmin") },
    );

    return (
        <>
            {/* The header bar already names the page in its breadcrumb. */}
            <h1 className="sr-only">{t("common.profile")}</h1>
            <ProfileClient model={model} />
        </>
    );
}
