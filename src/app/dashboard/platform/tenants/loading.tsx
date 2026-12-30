"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Tenants page while it loads: its tab, the numbers and the tenants. */
export default function TenantsLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("platform.loadingTheTenants")} tabsClassName="md:w-40" rowClassName="h-12" />;
}
