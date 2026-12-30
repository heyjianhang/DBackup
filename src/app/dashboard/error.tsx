"use client";

import { useTranslations } from "@/i18n/client";
import { useEffect } from "react";
import Link from "next/link";
import { RotateCw, TriangleAlert } from "lucide-react";
import { PageProblem } from "@/components/layout/page-problem";
import { Button } from "@/components/ui/button";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";

const log = logger.child({ component: "dashboard-error" });

/**
 * A page of the dashboard that failed, shown inside the frame, so the sidebar still leads to every
 * other page. The message of an error on the server stays there, its id finds it in the log.
 */
export default function DashboardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
    const t = useTranslations();
    useEffect(() => {
        log.error("A page of the dashboard failed", { digest: error.digest }, wrapError(error));
    }, [error]);

    return (
        <PageProblem
            icon={TriangleAlert}
            title={t("common.thisPageCouldNotBeLoaded")}
            detail={error.digest ? t("common.errorID", { digest: error.digest }) : undefined}
            actions={
                <>
                    <Button onClick={() => retry()}>
                        <RotateCw />
                        {t("common.tryAgain")}
                    </Button>
                    <Button variant="outline" asChild>
                        <Link href="/dashboard">{t("common.goToTheOverview")}</Link>
                    </Button>
                </>
            }
        >
            {t("common.tryAgainIfItKeepsFailing")}
        </PageProblem>
    );
}
