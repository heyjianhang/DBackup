"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** History while it loads: its tabs, the numbers of 30 days and the runs. */
export default function HistoryLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("history.loadingTheHistory")} tabsClassName="md:w-64" />;
}
