"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Jobs page while it loads: its tab, the numbers and the jobs. */
export default function JobsLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("jobs.loadingTheJobs")} tabsClassName="md:w-40" rowClassName="h-14" />;
}
