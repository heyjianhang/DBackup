"use client";

import { useTranslations } from "@/i18n/client";
import Link from "next/link";
import { Building2, UserRound } from "lucide-react";
import { PageProblem } from "@/components/layout/page-problem";
import { Button } from "@/components/ui/button";

/**
 * The Overview of an account that works in no tenant yet, like someone whose group an upgrade or
 * an admin took away. Every page it may not open leads here, so it says calmly what is missing
 * and keeps the own profile one click away.
 */
export function NoTenantNote() {
    const t = useTranslations();
    return (
        <PageProblem
            icon={Building2}
            title={t("common.youWorkInNoTenantYet")}
            actions={
                <Button asChild>
                    <Link href="/dashboard/profile">
                        <UserRound />
                        {t("common.openYourProfile")}
                    </Link>
                </Button>
            }
        >
            {t("common.connectionsJobsAndBackupsBelongTo")}
        </PageProblem>
    );
}
