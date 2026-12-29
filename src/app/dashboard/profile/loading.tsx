"use client";

import { useTranslations } from "@/i18n/client";
import { SettingsSkeleton } from "@/components/dashboard/settings/settings-skeleton";

/** The profile while it loads, in the frame of Settings it is built in. */
export default function ProfileLoading() {
    const t = useTranslations();
    return <SettingsSkeleton label={t("profile.loadingYourProfile")} />;
}
