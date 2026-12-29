"use client";

import { useTranslations } from "@/i18n/client";
import { RecordPageSkeleton } from "@/components/layout/page-skeletons";

/** The page of a run while it loads. */
export default function RunLoading() {
    const t = useTranslations();
    return <RecordPageSkeleton label={t("history.loadingTheRun")} />;
}
