"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** Users & Groups of the platform while it loads: its tabs, the numbers and the list. */
export default function PlatformUsersLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("platform.loadingEveryAccount")} tabsClassName="md:w-96" rows={5} rowClassName="h-12" />;
}
