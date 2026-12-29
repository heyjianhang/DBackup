"use client";

import { useTranslations } from "@/i18n/client";
import { useState } from "react";
import { CalendarClock, Trash } from "lucide-react";
import { toast } from "sonner";
import { DialogItemList } from "@/components/ui/confirm-dialog";
import { TrashConfirmDialog, toastMovedToTrash, useTrashUntil } from "@/components/ui/delete-mode";
import { useTrash } from "@/components/trash/use-trash";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { JobListItem } from "@/services/jobs/job-list-service";
import { describeSchedule } from "./job-schedule";

const log = logger.child({ component: "job-delete-dialog" });

interface JobDeleteDialogProps {
    job: JobListItem;
    onClose: () => void;
    onDeleted: (id: string) => void;
    /** After Undo brought it back, to load the list again. */
    onRestored: () => void | Promise<void>;
}

/**
 * Asks before deleting one job, then moves it to Recently deleted or deletes it at once. It looks
 * like the bulk confirmation.
 */
export function JobDeleteDialog({ job, onClose, onDeleted, onRestored }: JobDeleteDialogProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const trash = useTrash("job", onRestored);
    const until = useTrashUntil(trash.days);

    const remove = async (permanently: boolean) => {
        setPending(true);
        try {
            const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}${permanently ? "?permanently=true" : ""}`, { method: "DELETE" });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                if (permanently) toast.success(t("common.jobDeleted"));
                else toastMovedToTrash(t("common.movedToRecentlyDeleted", { name: job.name }), trash.days, () => trash.undo([job.id]), t);
                onDeleted(job.id);
            } else {
                toast.error(data?.error || t("jobs.theJobCouldNotBeDeleted"));
            }
        } catch (error) {
            log.error("Deleting a job failed", { jobId: job.id }, wrapError(error));
            toast.error(t("jobs.theJobCouldNotBeDeleted"));
        } finally {
            setPending(false);
            onClose();
        }
    };

    return (
        <TrashConfirmDialog
            onOpenChange={(open) => !open && onClose()}
            icon={Trash}
            title={t("jobs.deleteTitle")}
            description={t("jobs.kept")}
            confirmLabel={t("job.delete")}
            days={trash.days}
            canDeletePermanently={trash.canDeletePermanently}
            restoreLine={job.enabled ? t("jobs.restoreItUntilAndItRuns", { until }) : undefined}
            permanentLine={t("jobs.permanent")}
            permanentNotice={t("common.isGoneAtOnceDBackupKeeps", { name: job.name })}
            isPending={pending}
            onConfirm={(permanently) => void remove(permanently)}
        >
            <DialogItemList items={[{ name: job.name, detail: describeSchedule(job.schedulePreset?.schedule ?? job.schedule, t).text, icon: CalendarClock }]} />
        </TrashConfirmDialog>
    );
}
