"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { removeAssignmentRule } from "@/app/actions/tenant/database-assignments";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { RuleRow, SourceAssignments } from "@/services/tenant/database-assignments";
import { ruleLosses } from "./assignment-model";

const log = logger.child({ component: "assignment-rule-remove" });

interface RuleRemoveDialogProps {
    serverId: string;
    rule: RuleRow;
    data: SourceAssignments;
    onClose: () => void;
    onRemoved: () => void;
}

/**
 * Asks before a rule ends. The tenant loses every database the rule gives now, and keeps the
 * backups of them made while the rule gave them, like after an assignment ended.
 */
export function RuleRemoveDialog({ serverId, rule, data, onClose, onRemoved }: RuleRemoveDialogProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const losses = useMemo(() => ruleLosses(data, rule.id, new Date()), [data, rule.id]);

    const remove = async () => {
        setPending(true);
        try {
            const result = await removeAssignmentRule(serverId, rule.id);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            toast.success(t("explorer.theRuleIsRemoved", { pattern: rule.pattern }), { description: t("explorer.keepsTheBackupsOfItsTime", { tenantName: rule.tenantName }) });
            onRemoved();
        } catch (error: unknown) {
            log.warn("Removing a rule failed", { ruleId: rule.id }, wrapError(error));
            toast.error(t("explorer.theRuleCouldNotBeRemoved"));
        } finally {
            setPending(false);
        }
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            destructive
            title={t("explorer.removeTheRule", { pattern: rule.pattern })}
            note={t("restore.undo")}
            description={t("explorer.losesTheDatabasesThisRuleGives", { tenantName: rule.tenantName })}
            confirmLabel={t("explorer.removeRule")}
            isPending={pending}
            onConfirm={() => void remove()}
        >
            {losses.length > 0 ? (
                <DialogItemList
                    size="small"
                    items={losses.map((loss) => ({
                        name: loss.name,
                        detail: loss.next ? t("explorer.goesToRule", { tenantName: loss.next.tenantName, pattern: loss.next.pattern }) : t("explorer.goesToNobodyElse"),
                    }))}
                />
            ) : (
                <p className="text-sm text-muted-foreground">{t("explorer.itGivesNoDatabaseOfThe")} {rule.tenantName}.</p>
            )}
        </ConfirmDialog>
    );
}
