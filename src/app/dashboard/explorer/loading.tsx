"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Database Explorer while it loads: its tabs, the numbers and the list. */
export default function ExplorerLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("common.loadingTheDatabases")} tabsClassName="md:w-64" />;
}
