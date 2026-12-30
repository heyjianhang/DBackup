"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Backups page while it loads: its tabs, the numbers and the list. */
export default function BackupsLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("backups.loadingTheBackups")} tabsClassName="md:w-64" />;
}
