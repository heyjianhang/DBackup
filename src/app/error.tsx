"use client";

import { useTranslations } from "@/i18n/client";
import { useEffect } from "react";
import Link from "next/link";
import { RotateCw, TriangleAlert } from "lucide-react";
import { PageProblem, PageProblemScreen } from "@/components/layout/page-problem";
import { Button } from "@/components/ui/button";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";

const log = logger.child({ component: "app-error" });

/**
 * An error outside a page of the dashboard, like on the login page or in the frame of the
 * dashboard itself, on a page of its own.
 */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
    const t = useTranslations();
    useEffect(() => {
        log.error("A page failed", { digest: error.digest }, wrapError(error));
    }, [error]);

    return (
        <PageProblemScreen>
            <PageProblem
                icon={TriangleAlert}
                title={t("common.somethingWentWrongError")}
                className="w-full max-w-lg"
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
        </PageProblemScreen>
    );
}
