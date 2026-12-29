"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useMemo, useState } from "react";
import { Loader2, Lock, Share2, Trash2, TriangleAlert, Unlink } from "lucide-react";
import { toast } from "sonner";
import { deleteSharedBackups, previewShareLoss, saveConnectionShare, stopSharingWith } from "@/app/actions/tenant/connection-share";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog, DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatBytes, cn } from "@/lib/utils";
import type { ConnectionShareView, ShareSettings, ShareTenantUse } from "@/services/sharing/connection-shares";
import { ChoiceCards } from "./connection-mode-choice";
import { SwitchList, SwitchRow } from "./setting-switches";

const plural = (count: number, one: string, many: string, t = english) => t.count(count, one, many);

/** What a tenant loses with a connection, in one line. */
function lossLine(use: ShareTenantUse, destination: boolean, t = english): string {
    if (!destination) return t("adapter.andLoseTheChannel", { items: plural(use.templates, "template", "templates", t), items2: plural(use.jobs, "job", "jobs", t) });
    const backups = use.backups === null ? t("adapter.itsBackupsHereAreDeleted") : t("adapter.itsHereAreDeleted", { items: plural(use.backups, "backup", "backups", t), detail: use.size ? `, ${formatBytes(use.size, 1)},` : "" });
    return t("adapter.andStopWritingHere", { backups, items: plural(use.jobs, "job", "jobs", t) });
}

/** The tenants that lose a connection with what each loses, for a confirmation. */
function LossList({ losing, destination }: { losing: ShareTenantUse[]; destination: boolean }) {
    const t = useTranslations();
    return (
        <ul className="divide-y rounded-lg border">
            {losing.map((use) => (
                <li key={use.tenantId} className="px-3 py-2.5">
                    <p className="text-sm font-medium">{use.name}</p>
                    <p className="text-xs text-muted-foreground">{lossLine(use, destination, t)}</p>
                </li>
            ))}
        </ul>
    );
}

/**
 * Who gets a destination or a channel, and on what terms. Saving it for fewer tenants asks first
 * and says what each of them loses, on a destination its backups there. Someone of a platform group
 * of some tenants ticks the tenants it reaches, and the tenants beyond it that get the connection
 * already stay ticked as they are, with the terms that hold for them too.
 */
export function ConnectionShareDialog({ view, onOpenChange, onSaved }: { view: ConnectionShareView; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
    const t = useTranslations();
    const destination = view.kind === "destination";
    const [settings, setSettings] = useState<ShareSettings>(() => ({
        ...view.settings,
        // A connection nobody gets yet starts with every tenant ticked off and the cards on Picked.
        tenantIds: view.settings.allTenants ? view.candidates.map((tenant) => tenant.id) : view.settings.tenantIds,
    }));
    const [saving, setSaving] = useState(false);
    const [losing, setLosing] = useState<ShareTenantUse[] | null>(null);
    const picked = useMemo(() => new Set(settings.tenantIds), [settings.tenantIds]);
    const count = settings.allTenants ? view.candidates.length : settings.tenantIds.length;
    const { reach } = view;

    const toggle = (id: string, on: boolean) =>
        setSettings((current) => ({ ...current, tenantIds: on ? [...current.tenantIds, id] : current.tenantIds.filter((entry) => entry !== id) }));

    const save = async (confirmed: boolean) => {
        setSaving(true);
        try {
            const result = await saveConnectionShare(view.configId, settings, confirmed);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            // Counts only the tenants the viewer reaches, the others show by no number.
            toast.success(count > 0
                ? t("adapter.isSharedWith", { name: view.name, items: plural(count, "tenant", "tenants", t), detail: reach.beyond ? t("adapter.andTheTenantsBeyondYourReach") : "" })
                : reach.beyond ? t("adapter.staysSharedWithTheTenantsBeyond", { name: view.name }) : t("adapter.isNoLongerShared", { name: view.name }));
            onOpenChange(false);
            onSaved();
        } finally {
            setSaving(false);
        }
    };

    const submit = async () => {
        setSaving(true);
        const preview = await previewShareLoss(view.configId, { allTenants: settings.allTenants, tenantIds: settings.tenantIds }).catch(() => null);
        setSaving(false);
        if (!preview || !preview.success) {
            toast.error(preview && !preview.success ? preview.error : t("adapter.theChangeCouldNotBeChecked"));
            return;
        }
        if (preview.data.length > 0) setLosing(preview.data);
        else await save(false);
    };

    return (
        <>
            <Dialog open onOpenChange={(open) => !saving && onOpenChange(open)}>
                <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-xl")}>
                    <DialogHead tone="edit" icon={Share2}>
                        <DialogTitle className="text-base">{t("adapter.share")} {view.name}</DialogTitle>
                        <DialogDescription className={dialogNoteClass("edit")}>{t("adapter.whoGetsItAndOnWhat")}</DialogDescription>
                    </DialogHead>
                    <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[calc(95dvh-9.5rem)]">
                        <div className="space-y-5 p-5">
                            {view.cleanupPending && (
                                <p className="flex items-start gap-2 rounded-lg border border-warning/35 bg-warning/5 px-3 py-2.5 text-sm">
                                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                                    {t("adapter.nobodyGets")} {view.name} {t("adapter.anyMoreButWhatItsCustomers")}
                                </p>
                            )}
                            <div className="space-y-2.5">
                                <Label>{t("adapter.whoSeesIt")}</Label>
                                <ChoiceCards
                                    value={settings.allTenants ? "all" : "picked"}
                                    onValueChange={(value) => setSettings((current) => ({ ...current, allTenants: value === "all" }))}
                                    options={[
                                        {
                                            value: "all",
                                            title: t("common.allTenants"),
                                            description: reach.allTenants ? t("adapter.everyTenantOfTodayAndEvery") : t("adapter.theOfTodayAndEveryNew", { count: view.candidates.length }),
                                            disabled: Boolean(reach.allTenants),
                                            badge: reach.allTenants ? t("adapter.beyondYourReach") : undefined,
                                        },
                                        { value: "picked", title: t("adapter.pickedTenants"), description: t("adapter.onlyTheTenantsTickedBelow") },
                                    ]}
                                />
                                {reach.allTenants && <p className="text-xs text-muted-foreground">{reach.allTenants}</p>}
                                {!settings.allTenants && (
                                    <ul className="divide-y rounded-lg border">
                                        {view.candidates.map((tenant) => {
                                            const use = view.uses.find((entry) => entry.tenantId === tenant.id);
                                            return (
                                                <li key={tenant.id}>
                                                    <Label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 font-normal">
                                                        <Checkbox checked={picked.has(tenant.id)} onCheckedChange={(on) => toggle(tenant.id, on === true)} />
                                                        <span className="min-w-0 flex-1 truncate text-sm">{tenant.name}</span>
                                                        <span className="shrink-0 text-xs text-muted-foreground">
                                                            {use ? (destination ? t("adapter.writeHere", { items: plural(use.jobs, "job", "jobs", t) }) : `${plural(use.templates, "template", "templates", t)}`) : t("adapter.doesNotUseIt")}
                                                        </span>
                                                    </Label>
                                                </li>
                                            );
                                        })}
                                        {reach.beyond && (
                                            <li className="flex items-center gap-3 px-3 py-2.5" title={t("adapter.yourPlatformGroupDoesNotReach")}>
                                                <Checkbox checked disabled aria-label={t("adapter.tenantsBeyondYourReach")} />
                                                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{t("adapter.tenantsBeyondYourReach")}</span>
                                                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                                                    <Lock className="size-3" aria-hidden="true" />
                                                    {t("common.stayAsTheyAre")}
                                                </span>
                                            </li>
                                        )}
                                    </ul>
                                )}
                            </div>

                            {destination && (
                                <div className="space-y-2.5">
                                    <Label>{t("adapter.whatTheyMayPutOnIt")}</Label>
                                    <SwitchList>
                                        <SwitchRow
                                            title={t("adapter.onlyEncryptedBackups")}
                                            description={reach.terms ?? t("adapter.aJobOfATenantWrites")}
                                            checked={settings.encryptedOnly}
                                            disabled={Boolean(reach.terms)}
                                            onCheckedChange={(on) => setSettings((current) => ({ ...current, encryptedOnly: on }))}
                                        />
                                    </SwitchList>
                                    <p className="text-xs text-muted-foreground">
                                        {t("adapter.aTenantWritesToTenantsAnd")}
                                    </p>
                                </div>
                            )}

                            {view.kind === "channel" && (view.email ? (
                                <div className="space-y-2.5">
                                    <Label>{t("adapter.whoGetsTheMail")}</Label>
                                    <ChoiceCards
                                        value={settings.ownRecipients ? "own" : "fixed"}
                                        onValueChange={(value) => setSettings((current) => ({ ...current, ownRecipients: value === "own" }))}
                                        options={[
                                            { value: "own", title: t("adapter.theRecipientsEachTenantPicks"), description: t("adapter.theServerTheLoginAndThe"), disabled: Boolean(reach.terms) },
                                            { value: "fixed", title: t("adapter.theRecipientsSetHere"), description: t("adapter.theMailComesToThisTenant"), disabled: Boolean(reach.terms) },
                                        ]}
                                    />
                                    {reach.terms && <p className="text-xs text-muted-foreground">{reach.terms}</p>}
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">{t("adapter.aChatOrAWebhookSends")}</p>
                            ))}
                        </div>
                    </ScrollArea>
                    <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{t("common.cancel")}</Button>
                        <Button onClick={submit} disabled={saving || (!settings.allTenants && settings.tenantIds.length === 0 && view.uses.length === 0 && !view.cleanupPending)}>
                            {saving && <Loader2 className="animate-spin" />}
                            {count > 0 ? t("adapter.shareWith", { items: plural(count, "tenant", "tenants", t) }) : reach.beyond ? t("adapter.stopSharingWithYours") : t("adapter.stopSharing")}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            {losing && (
                <ConfirmDialog
                    open
                    onOpenChange={(open) => !open && setLosing(null)}
                    title={`${plural(losing.length, "tenant loses", "tenants lose", t)} ${view.name}`}
                    note={destination ? t("adapter.theirBackupsHereAreDeleted") : t("adapter.theirTemplatesLoseTheChannel")}
                    icon={Unlink}
                    destructive={destination}
                    tone={destination ? undefined : "warning"}
                    confirmLabel={destination ? t("adapter.saveAndDeleteTheirBackups") : t("common.save")}
                    isPending={saving}
                    onConfirm={() => save(true)}
                >
                    <LossList losing={losing} destination={destination} />
                </ConfirmDialog>
            )}
        </>
    );
}

/** Stops sharing with one tenant. On a destination its backups there go too, which its name confirms. */
export function StopSharingDialog({ view, use, onOpenChange, onDone }: { view: ConnectionShareView; use: ShareTenantUse; onOpenChange: (open: boolean) => void; onDone: () => void }) {
    const t = useTranslations();
    const destination = view.kind === "destination";
    const [typed, setTyped] = useState("");
    const [pending, setPending] = useState(false);
    const stop = async () => {
        setPending(true);
        const result = await stopSharingWith(view.configId, use.tenantId, true).catch(() => null);
        setPending(false);
        if (!result || !result.success) {
            toast.error(result && !result.success ? result.error : t("adapter.theSharingCouldNotBeChanged"));
            return;
        }
        toast.success(t("adapter.isNoLongerSharedWith", { name: view.name, name2: use.name }));
        onOpenChange(false);
        onDone();
    };
    return (
        <ConfirmDialog
            open
            onOpenChange={onOpenChange}
            title={t("adapter.stopSharingWithConnectionShareDialog", { name: view.name, name2: use.name })}
            note={destination ? t("adapter.itsBackupsHereGoWithIt") : t("adapter.itsTemplatesLoseTheChannel")}
            icon={Unlink}
            destructive={destination}
            tone={destination ? undefined : "warning"}
            confirmLabel={destination ? t("adapter.stopSharingAndDelete", { detail: use.backups === null ? t("adapter.itsBackups") : plural(use.backups, "backup", "backups", t) }) : t("adapter.stopSharing")}
            isPending={pending}
            disabled={destination && typed.trim() !== use.name}
            onConfirm={stop}
        >
            <LossList losing={[use]} destination={destination} />
            <p className="text-sm text-muted-foreground">
                {destination
                    ? t("adapter.seesANoteAboutItOn", { name: use.name })
                    : t("adapter.seesANoteAboutItOnConnectionShareDialog", { name: use.name })}
                {view.settings.allTenants && t("adapter.theOtherTenantsKeepItA")}
            </p>
            {destination && (
                <div className="space-y-1.5">
                    <Label htmlFor="stop-sharing-name">{t("adapter.confirmName", { name: use.name })}</Label>
                    <Input id="stop-sharing-name" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
                </div>
            )}
        </ConfirmDialog>
    );
}

/** Deletes the backups of one tenant on a shared destination. Its jobs go on writing to it. */
export function DeleteTenantBackupsDialog({ view, use, onOpenChange, onDone }: { view: ConnectionShareView; use: ShareTenantUse; onOpenChange: (open: boolean) => void; onDone: () => void }) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const remove = async () => {
        setPending(true);
        const result = await deleteSharedBackups(view.configId, use.tenantId).catch(() => null);
        setPending(false);
        if (!result || !result.success) {
            toast.error(result && !result.success ? result.error : t("adapter.theBackupsCouldNotBeDeleted"));
            return;
        }
        toast.success(t("adapter.deletedOf", { items: plural(result.data.backups, "backup", "backups", t), name: use.name }));
        onOpenChange(false);
        onDone();
    };
    return (
        <ConfirmDialog
            open
            onOpenChange={onOpenChange}
            title={t("adapter.deleteTheBackupsOfOn", { name: use.name, name2: view.name })}
            note={t("restore.undo")}
            icon={Trash2}
            destructive
            confirmLabel={use.backups === null ? t("adapter.deleteItsBackups") : t("common.deleteConnectionShareDialog", { items: plural(use.backups, "backup", "backups", t) })}
            isPending={pending}
            onConfirm={remove}
            description={t("adapter.everyBackupOfOnThisDestination", { name: use.name, detail: use.size ? `, ${formatBytes(use.size, 1)}` : "" })}
        />
    );
}
