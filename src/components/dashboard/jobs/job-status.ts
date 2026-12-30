import { english, localized } from "@/i18n/translate";
import { attentionOf, combineAttention, type TabAttention } from "@/lib/core/tab-attention";
import type { JobFilter, JobStats } from "@/services/jobs/job-page-types";

export type { JobFilter };

/** The quick filters of the Jobs page. Which job each holds, the server says, see `job-page-service.ts`. */
export const localizedJobFilters = localized<{ value: JobFilter; label: string }[]>((t) => [
    { value: "all", label: t("history.all") },
    { value: "attention", label: t("common.needsAttention") },
    { value: "running", label: t("run.running") },
    { value: "paused", label: t("run.paused") },
]);
export const JOB_FILTERS = localizedJobFilters(english);

/** The dot of the Jobs tab, the jobs of Needs attention: red for a failed last run, amber for one that missed a copy. */
export function jobsAttention(stats: Pick<JobStats, "failed" | "partial">, t = english): TabAttention | undefined {
    return combineAttention(
        attentionOf("destructive", stats.failed.names, t("common.failedOnItsLastRun"), t("jobs.failedOnTheirLastRun"), stats.failed.count),
        attentionOf("warning", stats.partial.names, t("common.missedACopyOnItsLast"), t("jobs.missedACopyOnTheirLast"), stats.partial.count),
    );
}
