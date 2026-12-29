"use client";

import { useTranslations } from "@/i18n/client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useUserPreferences } from "@/hooks/use-user-preferences";
import { logger } from "@/lib/logging/logger";
import { runHref, type RunOrigin } from "@/components/dashboard/history/run-links";

const log = logger.child({ component: "dashboard-run-job" });

/**
 * Starts a job from the dashboard. Follows the user's preference to jump to the new run, and
 * otherwise refreshes the page so the run shows up right away.
 */
/** Start a job, and follow its run on its page when the user wants that. `from` names where the page leads back to. */
export function useRunJob(from: RunOrigin = "overview") {
    const t = useTranslations();
    const router = useRouter();
    const { autoRedirectOnJobStart } = useUserPreferences();
    const [startingJobId, setStartingJobId] = useState<string | null>(null);

    const runJob = useCallback(async (jobId: string, jobName: string) => {
        setStartingJobId(jobId);
        try {
            const res = await fetch(`/api/jobs/${jobId}/run`, { method: "POST" });
            const data = await res.json();
            if (!data.success) {
                toast.error(t("common.couldNotStart", { name: jobName, value: data.error ?? t("common.unknownError") }));
                return;
            }
            toast.success(t("history.startedToast", { name: jobName }));
            if (data.executionId && autoRedirectOnJobStart) {
                router.push(runHref(data.executionId, from));
            } else {
                router.refresh();
            }
        } catch (error) {
            log.error("Starting a job from the dashboard failed", { jobId }, error instanceof Error ? error : undefined);
            toast.error(t("common.theRunRequestFailed"));
        } finally {
            setStartingJobId(null);
        }
    }, [router, autoRedirectOnJobStart, from, t]);

    return { runJob, startingJobId };
}
