"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { Info, Loader2, Zap } from "lucide-react";
import { toast } from "sonner";
import { setDatabaseOnDemand, setRuleOnDemand } from "@/app/actions/tenant/database-assignments";
import { ChoiceCards, type ModeOption } from "@/components/adapter/connection-mode-choice";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NumberStepper } from "@/components/ui/number-stepper";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { ON_DEMAND_DEFAULT, ON_DEMAND_MAX, ON_DEMAND_MIN, ON_DEMAND_OFF, onDemandSource, type OnDemandSource } from "@/lib/tenant/sharing";
import { cn } from "@/lib/utils";

const log = logger.child({ component: "assignment-on-demand-dialog" });

/** What backups on demand are set for: one database given by name, or every database of a rule. */
export type OnDemandTarget = (
    | { kind: "database"; name: string }
    | { kind: "rule"; ruleId: string; pattern: string }
) & {
    tenantName: string;
    /** What it stores: null as the tenant, 0 off, else its own number a day. */
    perDay: number | null;
    /** What the platform lets the tenant start of every database, null for none. */
    tenantPerDay: number | null;
};

interface OnDemandDialogProps {
    serverId: string;
    serverName: string;
    target: OnDemandTarget;
    onClose: () => void;
    onSaved: () => void;
}

/** "3 a day", "none" or "off here", what a stored number allows. */
const words = (perDay: number | null, tenantName: string, t = english) =>
    perDay === null ? t("explorer.as", { tenantName }) : perDay === ON_DEMAND_OFF ? t("explorer.offHere") : t("common.aDay", { perDay });

/**
 * Backups on demand of a database given to a tenant, or of every database a rule gives, in the
 * violet of an edit: as the tenant, which follows the number the platform sets for it, a number of
 * its own, or off. The tenant then starts a backup of its database itself, which runs the job of
 * this server for that database alone, in this tenant's queue.
 */
export function OnDemandDialog({ serverId, serverName, target, onClose, onSaved }: OnDemandDialogProps) {
    const t = useTranslations();
    const [choice, setChoice] = useState<OnDemandSource>(onDemandSource(target.perDay));
    const [perDay, setPerDay] = useState(target.perDay !== null && target.perDay !== ON_DEMAND_OFF ? target.perDay : target.tenantPerDay ?? ON_DEMAND_DEFAULT);
    const [pending, setPending] = useState(false);
    const database = target.kind === "database";
    const what = database ? target.name : t("explorer.theDatabasesOfTheRule", { pattern: target.pattern });
    const value = choice === "tenant" ? null : choice === "off" ? ON_DEMAND_OFF : perDay;
    const changed = value !== target.perDay;
    const tenantWords = target.tenantPerDay === null ? "none" : t("common.aDay", { perDay: target.tenantPerDay });

    const options: ModeOption[] = [
        {
            value: "tenant",
            title: t("explorer.asAssignmentOnDemandDialog", { tenantName: target.tenantName, tenantWords }),
            description: t("explorer.followsTheNumberThePlatformSets", { tenantName: target.tenantName }),
        },
        {
            value: "own",
            title: t("explorer.aNumberOfItsOwn"),
            description: database ? t("explorer.onlyForTheOtherDatabasesOf", { name: target.name, tenantName: target.tenantName }) : t("explorer.forEachDatabaseOfTheRule", { tenantName: target.tenantName }),
            content: (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <NumberStepper
                        aria-label={t("common.backupsADay")}
                        value={perDay}
                        onValueChange={setPerDay}
                        min={ON_DEMAND_MIN}
                        max={ON_DEMAND_MAX}
                        decrementLabel={t("common.fewerADay")}
                        incrementLabel={t("common.moreADay")}
                        disabled={pending}
                        className="w-28"
                    />
                    {t("explorer.aDayWhatever")} {target.tenantName} {t("explorer.hasAssignmentOnDemandDialog")}
                </span>
            ),
        },
        {
            value: "off",
            title: database ? t("explorer.offFor", { name: target.name }) : t("explorer.offForTheDatabasesOfThe"),
            description: t("explorer.cannotStartABackupOfWhatever", { tenantName: target.tenantName, detail: database ? target.name : "them" }),
        },
    ];

    const save = async () => {
        setPending(true);
        try {
            const result = database
                ? await setDatabaseOnDemand(serverId, target.name, value)
                : await setRuleOnDemand(serverId, target.ruleId, value);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            toast.success(value === null
                ? t("common.followsAgain", { detail: database ? target.name : t("explorer.theRule"), tenantName: target.tenantName })
                : value === ON_DEMAND_OFF ? t("explorer.backupsOnDemandAreOffFor", { what }) : t("explorer.mayStartADayOf", { tenantName: target.tenantName, value, value3: t.unit(value, "backup", "backups"), what }));
            onSaved();
        } catch (error: unknown) {
            log.warn("Changing backups on demand failed", { serverId }, wrapError(error));
            toast.error(t("common.backupsOnDemandCouldNotBe"));
        } finally {
            setPending(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
            <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-xl")}>
                <DialogHead tone="edit" icon={Zap}>
                    <DialogTitle className="text-base">{t("common.backupsOnDemand")}</DialogTitle>
                    <DialogDescription className={dialogNoteClass("edit")}>
                        {database ? target.name : <span className="font-mono">{target.pattern}</span>} · {target.tenantName} {t("common.on")} {serverName}
                    </DialogDescription>
                </DialogHead>

                <div className="space-y-4 p-5">
                    <ChoiceCards value={choice} onValueChange={(next) => setChoice(next as OnDemandSource)} options={options} className="sm:grid-cols-1" disabled={pending} aria-label={t("common.backupsOnDemand")} />
                    <p className="flex gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground">
                        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <span>
                            {t("explorer.eachOneRunsTheJobOf")} {serverName} {t("explorer.forThatDatabaseAloneInYour")}
                            {database ? "" : t("explorer.theNumberCountsForEachDatabase")} {t("explorer.aDayEndsAtMidnightIn")}
                        </span>
                    </p>
                </div>

                <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                    {changed && (
                        <span className="mr-auto min-w-0 truncate text-xs text-muted-foreground">
                            {t("explorer.changedFrom")} {words(target.perDay, target.tenantName, t)} {t("common.toAssignmentOnDemandDialog")} {words(value, target.tenantName, t)}
                        </span>
                    )}
                    <Button variant="outline" onClick={onClose} disabled={pending}>{t("common.cancel")}</Button>
                    <Button onClick={() => void save()} disabled={!changed || pending}>
                        {pending ? <Loader2 className="animate-spin" /> : <Zap />}
                        {t("common.save")}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
