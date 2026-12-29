"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** Connections while they load: the tabs of the four lists, the numbers and the list. */
export default function ConnectionsLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("connections.loadingTheConnections")} tabsClassName="md:w-[36rem]" />;
}
