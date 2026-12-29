"use client";

import { useTranslations } from "@/i18n/client";
import { QuickFilter } from "@/components/ui/quick-filter";
import { localizedJobFilters, type JobFilter } from "./job-status";

/** Failed and partial runs are red like the issues of a connection, a run in progress is the running blue. */
const DOTS: Partial<Record<JobFilter, string>> = { attention: "bg-destructive", running: "bg-info" };

interface JobStatusFilterProps {
    value: JobFilter;
    onChange: (value: JobFilter) => void;
    /** How many jobs each filter holds, from the server. None while the first page loads. */
    counts: Record<JobFilter, number> | null;
}

/** The quick filters of the Jobs page with how many jobs each holds, beside the search like on the Connections page. */
export function JobStatusFilter({ value, onChange, counts }: JobStatusFilterProps) {
    const t = useTranslations();
    return (
        <QuickFilter
            aria-label={t("common.filterByStatus")}
            value={value}
            onChange={onChange}
            options={localizedJobFilters(t).map((filter) => ({
                ...filter,
                dot: DOTS[filter.value],
                count: counts?.[filter.value],
            }))}
        />
    );
}
