"use client";

import { useTranslations } from "@/i18n/client";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";

/** The Vault while it loads: its tabs, the numbers and the list. */
export default function VaultLoading() {
    const t = useTranslations();
    return <ListPageSkeleton label={t("vault.loadingTheVault")} tabsClassName="md:w-56" rows={4} />;
}
