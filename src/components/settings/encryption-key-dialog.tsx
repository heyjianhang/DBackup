"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useId, useState } from "react";
import { CircleCheck, Download, KeyRound, Loader2, Package, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { createEncryptionProfile } from "@/app/actions/backup/encryption";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import { downloadRecoveryKit } from "@/components/dashboard/vault/kit-download";

const log = logger.child({ component: "EncryptionKeyDialog" });

/** Leaves room for the head and the foot on a short screen. */
const BODY_SCROLL = "min-h-0 flex-1 *:data-[slot=scroll-area-viewport]:max-h-[calc(95dvh-9.5rem)] [&>[data-slot=scroll-area-viewport]>div]:block!";

/** A key as the dialog hands it back, without the key itself. */
export interface CreatedKey {
    id: string;
    name: string;
    description: string | null;
    /** Tells the key apart without showing it, see `keyIdOf`. */
    keyId?: string;
}

/** "Backup key", or "Backup key 2" and on when the Vault holds one by that name, since names are unique. */
export function freeKeyName(taken: string[], t = english): string {
    const names = new Set(taken);
    let name = t("settings.backupKey");
    for (let number = 2; names.has(name); number++) name = t("settings.backupKeyEncryptionKeyDialog", { number });
    return name;
}

interface KeyFormProps {
    /** The names of the keys in the Vault, which a new key cannot take. */
    taken: string[];
    onCreated: (key: CreatedKey) => void;
}

/** The content of the dialog, mounted on every open, so it starts with a name that is free. */
function KeyForm({ taken, onCreated }: KeyFormProps) {
    const t = useTranslations();
    const [name, setName] = useState(() => freeKeyName(taken, t));
    const [description, setDescription] = useState("");
    const [problem, setProblem] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const nameId = useId();
    const descriptionId = useId();

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return setProblem(t("common.giveTheKeyAName"));
        if (taken.includes(trimmed)) return setProblem(t("common.theVaultHoldsAKeyBy"));
        setIsSaving(true);
        try {
            const res = await createEncryptionProfile(trimmed, description.trim() || undefined);
            if (res.success && res.data) {
                toast.success(t("common.keyCreated"));
                onCreated({ id: res.data.id, name: res.data.name, description: res.data.description, keyId: res.data.keyId });
                return;
            }
            toast.error(res.error || t("common.theKeyCouldNotBeCreated"));
        } catch (error: unknown) {
            // Without the right to write to the Vault the action throws instead of answering.
            log.warn("Encryption key could not be created", {}, wrapError(error));
            toast.error(t("common.theKeyCouldNotBeCreated"));
        }
        setIsSaving(false);
    };

    return (
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogHead tone="create" icon={KeyRound} className="px-5 py-4">
                <DialogTitle className="text-base">{t("common.newKey")}</DialogTitle>
                <DialogDescription className={cn(dialogNoteClass("create"), "truncate")}>{t("settings.aKeyInTheVaultThat")}</DialogDescription>
            </DialogHead>

            <ScrollArea className={BODY_SCROLL}>
                <div className="space-y-5 p-5">
                    <div className="space-y-2">
                        <Label htmlFor={nameId}>{t("common.name")}</Label>
                        <Input
                            id={nameId}
                            value={name}
                            onChange={(event) => {
                                setName(event.target.value);
                                setProblem(null);
                            }}
                            maxLength={100}
                            autoComplete="off"
                            aria-invalid={problem ? true : undefined}
                            aria-describedby={problem ? `${nameId}-message` : undefined}
                        />
                        {problem && (
                            <p id={`${nameId}-message`} className="text-sm text-destructive">
                                {problem}
                            </p>
                        )}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor={descriptionId}>{t("common.description")}</Label>
                        <Input
                            id={descriptionId}
                            value={description}
                            onChange={(event) => setDescription(event.target.value)}
                            maxLength={500}
                            placeholder={t("common.optionalLikeWhichJobsItIs")}
                            autoComplete="off"
                        />
                    </div>
                    <ul className="grid gap-3 text-sm text-muted-foreground">
                        <li className="flex gap-3">
                            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                            {t("settings.dBackupMakesTheKeyItselfA")}
                        </li>
                        <li className="flex gap-3">
                            <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                            {t("settings.downloadItsRecoveryKitInThe")}
                        </li>
                    </ul>
                </div>
            </ScrollArea>

            <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                <DialogClose asChild>
                    <Button type="button" variant="ghost">{t("common.cancel")}</Button>
                </DialogClose>
                <Button type="submit" disabled={isSaving}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    {t("common.createKey")}
                </Button>
            </div>
        </form>
    );
}

interface KitStepProps {
    created: CreatedKey;
    onDone: () => void;
    onDownloaded?: () => void;
}

/**
 * Right after a key is made, the one moment its recovery kit is sure to be thought of. The green
 * of the head reports, so the dialog has no tone and its button stays neutral.
 */
function KitStep({ created, onDone, onDownloaded }: KitStepProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);

    const download = async () => {
        setPending(true);
        const done = await downloadRecoveryKit([created.id], t);
        setPending(false);
        if (!done) return;
        onDownloaded?.();
        onDone();
    };

    return (
        <>
            <DialogHead tone="success" icon={CircleCheck} className="px-5 py-4">
                <DialogTitle className="truncate text-base">{created.name} {t("settings.isReady")}</DialogTitle>
                <DialogDescription className={dialogNoteClass("success")}>{created.keyId ? t("common.keyID", { keyId: created.keyId }) : t("settings.aNewKeyInTheVault")}</DialogDescription>
            </DialogHead>
            <div className="grid min-w-0 gap-4 p-5">
                <p className="text-sm">
                    {t("settings.aBackupEncryptedWithThisKey")}
                </p>
                <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted/40 p-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true">
                        <Package className="size-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{t("settings.recoveryKitOf")} {created.name}</p>
                        <p className="text-xs text-muted-foreground">{t("settings.aZipWithTheKeyA")}</p>
                    </div>
                </div>
                <p className="text-xs text-muted-foreground">{t("settings.youCanDownloadItLaterFrom")}</p>
            </div>
            <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                <Button type="button" variant="outline" onClick={onDone} disabled={pending}>{t("common.later")}</Button>
                <Button type="button" onClick={download} disabled={pending}>
                    {pending ? <Loader2 className="animate-spin" /> : <Download />}
                    {t("common.downloadRecoveryKit")}
                </Button>
            </div>
        </>
    );
}

interface EncryptionKeyDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The names of the keys in the Vault. */
    taken: string[];
    onCreated: (key: CreatedKey) => void;
    /** Offers the recovery kit of the new key right after, as the Vault does. A field that picks a key closes at once. */
    withKit?: boolean;
    /** After the kit of the new key was downloaded, which the Vault notes on the key. */
    onKitDownloaded?: () => void;
}

/** Makes a new key in the Vault, from the Vault itself or from a field that picks one. */
export function EncryptionKeyDialog({ open, onOpenChange, taken, onCreated, withKit = false, onKitDownloaded }: EncryptionKeyDialogProps) {
    const [created, setCreated] = useState<CreatedKey | null>(null);

    const change = (next: boolean) => {
        if (!next) setCreated(null);
        onOpenChange(next);
    };

    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent tone={created ? undefined : "create"} showCloseButton={false} className={DIALOG_SURFACE}>
                {created ? (
                    <KitStep created={created} onDone={() => change(false)} onDownloaded={onKitDownloaded} />
                ) : (
                    <KeyForm
                        taken={taken}
                        onCreated={(key) => {
                            onCreated(key);
                            if (withKit) setCreated(key);
                        }}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
