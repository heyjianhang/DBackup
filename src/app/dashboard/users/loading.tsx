"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** Users & Groups while it loads: its tabs, the numbers and the list. */
export default function UsersLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("users.loadingUsersAndGroups")} tabsClassName="md:w-72" rows={5} rowClassName="h-12" />;
}
