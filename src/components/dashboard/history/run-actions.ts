"use client";

import { english } from "@/i18n/translate";
import { toast } from "sonner";
import { logger } from "@/lib/logging/logger";
import { wrapError } from "@/lib/logging/errors";

const log = logger.child({ component: "RunActions" });

/**
 * The name of the button that starts the job of a run again. A run of some databases alone, like
 * one a customer started, is no run its job repeats, so the button says it runs the whole job.
 */
export function runAgainLabel(run: { someDatabases?: true }, t = english): string {
    return run.someDatabases ? t("run.all") : t("run.again");
}

/** Start a job again. Returns the id of the new run, or null when it did not start. */
export async function startRun(jobId: string, name: string, t = english): Promise<string | null> {
    try {
        const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/run`, { method: "POST" });
        const body = await response.json();
        if (!body.success) {
            toast.error(t("common.couldNotStart", { name, value: body.error ?? t("common.unknownError") }));
            return null;
        }
        toast.success(t("history.startedToast", { name }));
        return typeof body.executionId === "string" ? body.executionId : null;
    } catch (error) {
        log.error("Starting a job again failed", { jobId }, wrapError(error));
        toast.error(t("common.theRunRequestFailed"));
        return null;
    }
}

/** Ask a live run to stop. */
export async function cancelRun(id: string, t = english): Promise<boolean> {
    try {
        const response = await fetch(`/api/executions/${encodeURIComponent(id)}/cancel`, { method: "POST" });
        const body = await response.json();
        if (!body.success) {
            toast.error(body.error || t("history.theRunCouldNotBeCancelled"));
            return false;
        }
        toast.success(t("cancel.request"));
        return true;
    } catch (error) {
        log.error("Cancelling a run failed", { id }, wrapError(error));
        toast.error(t("history.theRunCouldNotBeCancelled"));
        return false;
    }
}
