"use client";

import { useTranslations } from "@/i18n/client";
import { RecordPageSkeleton } from "@/components/layout/page-skeletons";

/** The page of a server while it loads. */
export default function ServerLoading() {
    const t = useTranslations();
    return <RecordPageSkeleton label={t("explorer.loadingTheServer")} />;
}
