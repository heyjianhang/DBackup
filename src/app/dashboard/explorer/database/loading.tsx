"use client";

import { useTranslations } from "@/i18n/client";
import { RecordPageSkeleton } from "@/components/layout/page-skeletons";

/** The page of a database while it loads. */
export default function DatabaseLoading() {
    const t = useTranslations();
    return <RecordPageSkeleton label={t("explorer.loadingTheDatabase")} />;
}
