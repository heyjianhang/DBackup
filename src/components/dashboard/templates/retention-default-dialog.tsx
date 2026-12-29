"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { setDefaultRetentionPolicy } from "@/app/actions/templates";
import { consequencesOf, RetentionConsequences, totalRemoved } from "@/components/templates/retention-consequences";
import { keepsPhrase } from "@/components/templates/retention-words";
import { useRetentionTargets } from "@/components/templates/use-retention-targets";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { RetentionRow } from "@/services/templates/templates-types";
import { count } from "./template-format";

const log = logger.child({ component: "RetentionDefaultDialog" });

interface RetentionDefaultDialogProps {
    policy: RetentionRow;
    /** The policy that is the default now, if there is one. */
    current: RetentionRow | null;
    onClose: () => void;
    onDone: () => void;
}

/**
 * Asks before a policy becomes the default. Every destination without a policy of its own follows
 * the default, so it names them with what their next run removes, in amber, since a new default
 * can remove backups elsewhere.
 */
export function RetentionDefaultDialog({ policy, current, onClose, onDone }: RetentionDefaultDialogProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const { targets, loading } = useRetentionTargets({ followers: true });
    const rows = useMemo(() => (targets ? consequencesOf(targets, policy.config, undefined, t) : []), [targets, policy.config, t]);
    const total = totalRemoved(rows);
    const followers = rows.length;

    const confirm = async () => {
        setPending(true);
        try {
            const result = await setDefaultRetentionPolicy(policy.id);
            if (result.success) {
                toast.success(t("templates.isTheDefaultPolicyNow", { name: policy.name }));
                onDone();
                return;
            }
            toast.error(result.error || t("templates.theDefaultCouldNotBeChanged"));
        } catch (error: unknown) {
            // Without the right to write templates the action throws instead of answering.
            log.warn("The default retention policy could not be changed", { policyId: policy.id }, wrapError(error));
            toast.error(t("templates.theDefaultCouldNotBeChanged"));
        } finally {
            setPending(false);
        }
    };

    const note = loading
        ? t("templates.workingOutWhatItRemoves")
        : total.backups > 0
          ? t("templates.removesAt", { count: count(total.backups, "backup", undefined, t), count2: count(total.destinations, "destination", undefined, t) })
          : t("templates.removesNoBackup");
    const description = loading || !targets
        ? t("templates.everyDestinationWithoutAPolicyOf")
        : followers === 0
          ? t("templates.noDestinationFollowsTheDefaultYet")
          : t("templates.noPolicyOfOwnAndThe", { count: count(followers, "destination", undefined, t), inflection: followers === 1 ? "has" : "have", inflection3: followers === 1 ? "its" : "their", inflection4: followers === 1 ? "follows" : "follow", keepsPhrase: keepsPhrase(policy.config, t), detail6: current ? current.name : t("templates.everyBackup") });

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            tone="warning"
            icon={Star}
            title={t("templates.makeTheDefault", { name: policy.name })}
            note={note}
            description={description}
            confirmLabel={t("templates.makeDefault")}
            isPending={pending}
            disabled={loading}
            onConfirm={confirm}
        >
            {(loading || followers > 0) && <RetentionConsequences targets={targets} loading={loading} config={policy.config} summary={false} shown={4} />}
            <p className="text-xs text-muted-foreground">{t("templates.destinationsThatPickedAPolicyKeep")}</p>
        </ConfirmDialog>
    );
}
