"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Templates page while it loads: its tabs, the numbers and the list. */
export default function TemplatesLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("templates.loadingTheTemplates")} tabsClassName="md:w-[36rem]" rows={4} rowClassName="h-12" />;
}
