"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Eye, KeyRound, Trash } from "lucide-react";
import { toast } from "sonner";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { localizedCredentialTypeInfo } from "@/components/settings/credential-types";
import { SshPublicKeyPanel } from "@/components/settings/ssh-public-key-panel";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, DialogItemList, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { TrashConfirmDialog, toastMovedToTrash } from "@/components/ui/delete-mode";
import { useTrash } from "@/components/trash/use-trash";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { shortFingerprint } from "@/lib/core/credential-holds";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { VaultCredential } from "@/services/vault/vault-types";
import { SecretField } from "./secret-field";
import { connectionHref, connectionKind, count } from "./vault-format";

const log = logger.child({ component: "credential-dialogs" });

/** Leaves room for the head and the foot on a short screen. */
const BODY_SCROLL = "min-h-0 flex-1 *:data-[slot=scroll-area-viewport]:max-h-[calc(95dvh-9.5rem)]";

/** The fields of a payload in the order people read them, with their names. Anything else follows as it is named. */
const localizedFields = localized<[string, string, boolean][]>((t) => [
    ["username", t("common.user"), false],
    ["user", t("common.user"), false],
    ["authType", t("common.signIn"), false],
    ["password", t("common.password"), true],
    ["accessKeyId", t("common.accessKeyID"), true],
    ["secretAccessKey", t("common.secretAccessKey"), true],
    ["clientId", t("common.clientID"), true],
    ["clientSecret", t("common.clientSecret"), true],
    ["refreshToken", t("vault.refreshToken"), true],
    ["token", t("common.token"), true],
    ["url", "URL", true],
    ["authHeader", t("common.authHeader"), true],
    ["privateKey", t("common.privateKey"), true],
    ["passphrase", t("vault.passphrase"), true],
]);

const localizedSignIn = localized<Record<string, string>>((t) => ({ password: t("common.password"), privateKey: t("common.privateKey"), agent: t("common.sSHAgent") }));

/** The fields worth showing, the public key left out, since the details show it anyway. */
function fieldsOf(payload: Record<string, unknown>, t = english): { label: string; value: string; mono: boolean }[] {
    const known = new Map(localizedFields(t).map(([key, label, mono]) => [key, { label, mono }]));
    const keys = [...localizedFields(t).map(([key]) => key).filter((key) => key in payload), ...Object.keys(payload).filter((key) => !known.has(key) && key !== "publicKey")];
    return keys.flatMap((key) => {
        const raw = payload[key];
        if (raw === undefined || raw === null || raw === "") return [];
        const value = key === "authType" ? localizedSignIn(t)[String(raw)] ?? String(raw) : typeof raw === "string" ? raw : JSON.stringify(raw);
        const field = known.get(key);
        return [{ label: field?.label ?? key, value, mono: field?.mono ?? true }];
    });
}

const capitalized = (text: string) => text[0].toUpperCase() + text.slice(1);

/**
 * Asks the server for the secret of a profile, which writes an entry to the audit log first. Null
 * when it was refused, which the toast explains. Called from a click, never from an effect, so a
 * reveal happens once per click.
 */
export async function revealSecret(profile: Pick<VaultCredential, "id">, t = english): Promise<Record<string, unknown> | null> {
    try {
        const response = await fetch(`/api/credentials/${profile.id}/reveal`);
        const body = await response.json().catch(() => null);
        if (response.ok && body?.success) return (body.data.payload ?? {}) as Record<string, unknown>;
        toast.error(body?.error || t("vault.theSecretCouldNotBeRevealed"));
    } catch (error) {
        log.error("Revealing a credential failed", { profileId: profile.id }, wrapError(error));
        toast.error(t("vault.theSecretCouldNotBeRevealed"));
    }
    return null;
}

interface RevealSecretDialogProps {
    profile: VaultCredential;
    /** Null while the server answers. */
    payload: Record<string, unknown> | null;
    onClose: () => void;
}

/** The secret of a profile in the clear. */
export function RevealSecretDialog({ profile, payload, onClose }: RevealSecretDialogProps) {
    const t = useTranslations();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent tone="warning" showCloseButton={false} className={DIALOG_SURFACE}>
                <DialogHead tone="warning" icon={Eye}>
                    <DialogTitle className="truncate text-base">{t("common.ofSharedServerActions", { backups: capitalized(localizedCredentialTypeInfo(t)[profile.type].noun), namesFor: profile.name })}</DialogTitle>
                    <DialogDescription className={dialogNoteClass("warning")}>{t("vault.thisWasWrittenToTheAudit")}</DialogDescription>
                </DialogHead>
                <ScrollArea className={BODY_SCROLL}>
                    <div className="space-y-4 p-5">
                        {payload === null ? (
                            <div className="space-y-4" aria-busy="true">
                                <Skeleton className="h-14 w-full" />
                                <Skeleton className="h-14 w-full" />
                            </div>
                        ) : (
                            fieldsOf(payload, t).map((field) => <SecretField key={field.label} {...field} />)
                        )}
                        <p className="text-xs text-muted-foreground">{t("vault.closingTheDialogHidesItAgain")}</p>
                    </div>
                </ScrollArea>
                <div className={cn(DIALOG_FOOTER, "flex justify-end")}>
                    <DialogClose asChild>
                        <Button variant="outline">{t("common.close")}</Button>
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** The public half of an SSH key, which is no secret, so it needs no reveal and no audit entry. */
export function PublicKeyDialog({ profile, onClose }: { profile: VaultCredential; onClose: () => void }) {
    const t = useTranslations();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-lg")}>
                <DialogHead tone="neutral" icon={KeyRound}>
                    <DialogTitle className="truncate text-base">{t("vault.publicKeyOf")} {profile.name}</DialogTitle>
                    <DialogDescription className={cn(dialogNoteClass("neutral"), "truncate")}>
                        {profile.fingerprint ? shortFingerprint(profile.fingerprint) : t("vault.thePartOfTheKeyA")}
                    </DialogDescription>
                </DialogHead>
                <ScrollArea className={BODY_SCROLL}>
                    <div className="p-5">
                        {profile.publicKey && <SshPublicKeyPanel publicKey={profile.publicKey} fingerprint={profile.fingerprint} fileName={profile.name} />}
                    </div>
                </ScrollArea>
                <div className={cn(DIALOG_FOOTER, "flex justify-end")}>
                    <DialogClose asChild>
                        <Button variant="outline">{t("common.close")}</Button>
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}

interface CredentialDeleteDialogProps {
    profile: VaultCredential;
    onClose: () => void;
    onDeleted: (id: string) => void;
    /** After Undo brought it back, to load the list again. */
    onRestored: () => void | Promise<void>;
}

/**
 * Deletes one profile into Recently deleted, or at once with the tick. While connections log in
 * with it, it names them with a way to each and keeps Delete off, since the server refuses it anyway.
 */
export function CredentialDeleteDialog({ profile, onClose, onDeleted, onRestored }: CredentialDeleteDialogProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const trash = useTrash("credential", onRestored);
    const used = profile.usedBy.length;

    const remove = async (permanently: boolean) => {
        setPending(true);
        try {
            const response = await fetch(`/api/credentials/${profile.id}${permanently ? "?permanently=true" : ""}`, { method: "DELETE" });
            const body = await response.json().catch(() => null);
            if (response.ok) {
                if (permanently) toast.success(t("vault.credentialProfileDeleted"));
                else toastMovedToTrash(t("common.movedToRecentlyDeleted", { name: profile.name }), trash.days, () => trash.undo([profile.id]), t);
                onDeleted(profile.id);
                return;
            }
            toast.error(body?.error || t("vault.theProfileCouldNotBeDeleted"));
        } catch (error) {
            log.error("Deleting a credential profile failed", { profileId: profile.id }, wrapError(error));
            toast.error(t("vault.theProfileCouldNotBeDeleted"));
        } finally {
            setPending(false);
        }
        onClose();
    };

    if (used > 0) {
        return (
            <ConfirmDialog
                open
                onOpenChange={(open) => !open && onClose()}
                icon={Trash}
                destructive
                title={t("common.deleteApiKeyConfirmDialogs", { name: profile.name })}
                note={t("vault.stillLogInWithIt", { count: count(used, "connection", undefined, t), suffix: used === 1 ? "s" : "" })}
                description={t("vault.giveThemAnotherLoginFirstThen")}
                confirmLabel={t("vault.deleteProfile")}
                disabled
                onConfirm={() => undefined}
            >
                <ScrollArea className="rounded-lg border *:data-[slot=scroll-area-viewport]:max-h-60">
                    <ul className="divide-y">
                        {profile.usedBy.map((connection) => (
                            <li key={`${connection.id}-${connection.slot}`} className="flex min-w-0 items-center gap-2.5 px-3 py-2">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border bg-muted/50" aria-hidden="true">
                                    <AdapterIcon adapterId={connection.adapterId} className="size-3.5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{connection.name}</div>
                                    <div className="truncate text-xs text-muted-foreground">{connectionKind(connection, t)}</div>
                                </div>
                                <Link href={connectionHref(connection)} className="flex shrink-0 items-center gap-1 rounded-sm text-xs font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50">
                                    {t("common.open")}
                                    <ArrowUpRight className="size-3 text-muted-foreground" aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </ScrollArea>
            </ConfirmDialog>
        );
    }

    const Icon = localizedCredentialTypeInfo(t)[profile.type].icon;
    return (
        <TrashConfirmDialog
            onOpenChange={(open) => !open && onClose()}
            icon={Trash}
            title={t("vault.deleteProfileCredentialDialogs")}
            confirmLabel={t("vault.deleteProfile")}
            days={trash.days}
            canDeletePermanently={trash.canDeletePermanently}
            permanentLine={t("vault.forALoginThatLeakedIt")}
            permanentNotice={t("common.isGoneAtOnceDBackupKeeps", { name: profile.name })}
            isPending={pending}
            onConfirm={(permanently) => void remove(permanently)}
        >
            <DialogItemList items={[{ name: profile.name, detail: localizedCredentialTypeInfo(t)[profile.type].title, icon: Icon }]} />
        </TrashConfirmDialog>
    );
}
