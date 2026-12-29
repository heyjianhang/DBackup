"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { Square } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { RunRow } from "@/services/history/run-types";
import { cancelRun } from "./run-actions";

type RunToCancel = Pick<RunRow, "id" | "name" | "type" | "status">;

/** What a cancel does to the run, said before it happens. */
export function cancelConsequence(run: RunToCancel, t = english): string {
    if (run.status === "Pending") return t("cancel.queued");
    if (run.type === "Restore") return t("cancel.restore");
    return t("cancel.backup");
}

/**
 * Asks before a live run stops, since a slip of the mouse would end a backup that ran for hours or
 * leave a restore halfway through its database. Null closes it.
 */
export function CancelRunDialog({ run, onClose, onCancelled }: { run: RunToCancel | null; onClose: () => void; onCancelled: () => void }) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);

    const confirm = async () => {
        if (!run) return;
        setPending(true);
        // cancelRun says in a toast how it went and never throws.
        const cancelled = await cancelRun(run.id, t);
        setPending(false);
        onClose();
        if (cancelled) onCancelled();
    };

    return (
        <ConfirmDialog
            open={run !== null}
            onOpenChange={(open) => !open && onClose()}
            title={run ? t("cancel.title", { name: run.name }) : t("history.cancelTheRun")}
            description={run ? cancelConsequence(run, t) : undefined}
            icon={Square}
            confirmLabel={t("run.cancel")}
            cancelLabel={run?.status === "Pending" ? t("cancel.wait") : t("cancel.keep")}
            destructive
            isPending={pending}
            onConfirm={() => void confirm()}
        />
    );
}
