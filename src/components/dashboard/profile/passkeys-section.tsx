"use client";

import { useTranslations } from "@/i18n/client";
import { useCallback, useEffect, useId, useState } from "react";
import { Fingerprint, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { togglePasskeyTwoFactor } from "@/app/actions/auth/user";
import { BackupRowMenu } from "@/components/dashboard/storage/explorer/backup-menus";
import { DateDisplay } from "@/components/utils/date-display";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth/client";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { SecretField, StepDialog } from "./security-dialogs";

const log = logger.child({ component: "passkeys-section" });

export interface PasskeyRow {
    id: string;
    name: string | null;
    createdAt: Date | string | null;
    /** Synced between the devices of a password manager, like iCloud Keychain. */
    backedUp: boolean;
}

/** The passkeys of the viewer, loaded from better-auth, and a way to load them again. */
export function usePasskeys() {
    const [passkeys, setPasskeys] = useState<PasskeyRow[] | null>(null);
    const load = useCallback(async () => {
        try {
            const result = await authClient.passkey.listUserPasskeys();
            const rows = (result.data ?? []).map((passkey) => ({ id: passkey.id, name: passkey.name ?? null, createdAt: passkey.createdAt ?? null, backedUp: !!passkey.backedUp }));
            setPasskeys(rows);
            return rows;
        } catch (error) {
            log.warn("Loading the passkeys failed", {}, wrapError(error));
            setPasskeys([]);
            return [];
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);
    return { passkeys, load };
}

function NameDialog({ open, onOpenChange, title, note, tone, confirm, initial, onSave }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    note: string;
    tone: "create" | "edit";
    confirm: string;
    initial: string;
    onSave: (name: string) => Promise<boolean>;
}) {
    const t = useTranslations();
    const [name, setName] = useState(initial);
    const [busy, setBusy] = useState(false);
    const id = useId();

    useEffect(() => {
        if (open) setName(initial);
    }, [open, initial]);

    const submit = async () => {
        if (!name.trim()) return;
        setBusy(true);
        const done = await onSave(name.trim());
        setBusy(false);
        if (done) onOpenChange(false);
    };

    return (
        <StepDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={tone}
            icon={tone === "create" ? Plus : Pencil}
            title={title}
            note={note}
            busy={busy}
            onSubmit={() => void submit()}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={busy || !name.trim()}>
                        {busy && <Loader2 className="animate-spin" />}
                        {confirm}
                    </Button>
                </>
            }
        >
            <div className="grid gap-2">
                <Label htmlFor={id}>{t("common.name")}</Label>
                <Input id={id} value={name} maxLength={60} placeholder={t("profile.likeMacBookProOrYubiKey")} autoFocus onChange={(event) => setName(event.target.value)} />
                <p className="text-xs text-muted-foreground">{t("profile.whereItLivesSoYouTell")}</p>
            </div>
        </StepDialog>
    );
}

interface PasskeysSectionProps {
    userId: string;
    canManage: boolean;
    /** The group may turn off the second factor, which deleting the last passkey does while it is one. */
    canEndFactor: boolean;
    /** A passkey counts as the second factor, which ends with the last passkey. */
    passkeyFactor: boolean;
    /** The account signs in with a password, which deleting a passkey of the second factor asks for. */
    hasPassword: boolean;
    passkeys: PasskeyRow[] | null;
    reload: () => Promise<PasskeyRow[]>;
    onFactorChanged: () => void;
}

/** The passkeys of the viewer with Add a passkey, and Rename and Delete on each. */
export function PasskeysSection({ userId, canManage, canEndFactor, passkeyFactor, hasPassword, passkeys, reload, onFactorChanged }: PasskeysSectionProps) {
    const t = useTranslations();
    const [adding, setAdding] = useState(false);
    const [renaming, setRenaming] = useState<PasskeyRow | null>(null);
    const [removing, setRemoving] = useState<PasskeyRow | null>(null);
    const [busy, setBusy] = useState(false);
    const [password, setPassword] = useState("");
    // The last passkey is the whole second factor while it counts as one, which the group may keep.
    const keepsLast = passkeyFactor && passkeys?.length === 1 && !canEndFactor;
    // Deleting it ends the second factor, which asks for the password like turning it off.
    const endsFactor = passkeyFactor && passkeys?.length === 1;
    // Every passkey of the second factor goes only with the password, not the last one alone.
    const asksPassword = passkeyFactor && hasPassword;

    const add = async (name: string) => {
        try {
            const result = await authClient.passkey.addPasskey({ name });
            if (result?.error) {
                toast.error(String(result.error.message || "") || t("profile.thePasskeyCouldNotBeAdded"));
                return false;
            }
            toast.success(t("profile.passkeyAdded"));
            await reload();
            return true;
        } catch (error) {
            log.warn("Adding a passkey failed", {}, wrapError(error));
            toast.error(t("profile.thePasskeyCouldNotBeAdded"));
            return false;
        }
    };

    const rename = async (name: string) => {
        if (!renaming) return false;
        try {
            const result = await authClient.passkey.updatePasskey({ id: renaming.id, name });
            if (result?.error) {
                toast.error(result.error.message || t("profile.thePasskeyCouldNotBeRenamed"));
                return false;
            }
            await reload();
            return true;
        } catch (error) {
            log.warn("Renaming a passkey failed", {}, wrapError(error));
            toast.error(t("profile.thePasskeyCouldNotBeRenamed"));
            return false;
        }
    };

    const remove = async () => {
        if (!removing) return;
        setBusy(true);
        try {
            const result = await authClient.passkey.deletePasskey({ id: removing.id, ...(asksPassword ? { password } : {}) });
            if (result?.error) {
                toast.error(result.error.message || t("profile.thePasskeyCouldNotBeDeleted"));
                return;
            }
            toast.success(t("profile.passkeyDeleted"));
            const rest = await reload();
            // Without a passkey none can count as the second factor any more.
            if (rest.length === 0 && passkeyFactor) {
                const toggled = await togglePasskeyTwoFactor(userId, false, asksPassword ? password : undefined);
                if (toggled.success) {
                    toast.info(t("profile.aPasskeyNoLongerCountsAs"));
                    onFactorChanged();
                }
            }
        } catch (error) {
            log.warn("Deleting a passkey failed", {}, wrapError(error));
            toast.error(t("profile.thePasskeyCouldNotBeDeleted"));
        } finally {
            setBusy(false);
            setRemoving(null);
            setPassword("");
        }
    };

    return (
        <div data-setting="profile.passkeys" className="overflow-hidden rounded-lg border">
            <div className="flex items-center gap-2 px-4 py-3">
                <span className="text-sm font-semibold">{t("profile.passkeys")}</span>
                {passkeys && <span className="text-xs text-muted-foreground tabular-nums">{passkeys.length}</span>}
                {canManage && (
                    <Button type="button" tone="create" size="sm" className="ml-auto" onClick={() => setAdding(true)}>
                        <Plus />
                        {t("profile.addAPasskey")}
                    </Button>
                )}
            </div>
            {passkeys === null ? (
                <div className="border-t px-4 py-3">
                    <Skeleton className="h-9 w-full" />
                </div>
            ) : passkeys.length === 0 ? (
                <p className="border-t px-4 py-3 text-sm text-muted-foreground">{t("profile.noPasskeyYetOneSignsYou")}</p>
            ) : (
                <ul className="divide-y border-t">
                    {passkeys.map((passkey) => (
                        <li key={passkey.id} className="flex min-w-0 items-center gap-3 px-4 py-2.5">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50" aria-hidden="true">
                                <Fingerprint className="size-4 text-muted-foreground" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">{passkey.name || t("profile.unnamedPasskey")}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {passkey.backedUp ? t("profile.syncedBetweenYourDevices") : t("profile.onOneDevice")}
                                    {passkey.createdAt && <> {t("profile.added")} <DateDisplay date={passkey.createdAt} format="P" /></>}
                                </p>
                            </div>
                            {canManage && (
                                <BackupRowMenu
                                    name={passkey.name || t("profile.unnamedPasskey")}
                                    groups={[
                                        { actions: [{ id: "rename", label: t("profile.rename"), icon: Pencil, onSelect: () => setRenaming(passkey), tone: "edit" }] },
                                        { actions: [{ id: "delete", label: t("common.delete"), icon: Trash2, onSelect: () => setRemoving(passkey), tone: "destructive", ...(keepsLast ? { disabled: true, note: t("profile.yourGroupMayNotTurnOff") } : {}) }] },
                                    ]}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <NameDialog open={adding} onOpenChange={setAdding} title={t("profile.addAPasskey")} note={t("profile.yourBrowserAsksForItNext")} tone="create" confirm={t("profile.addAPasskey")} initial="" onSave={add} />
            <NameDialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)} title={t("profile.renameThePasskey")} note={renaming?.name || t("profile.unnamedPasskey")} tone="edit" confirm={t("common.save")} initial={renaming?.name ?? ""} onSave={rename} />
            <ConfirmDialog
                open={removing !== null}
                onOpenChange={(open) => {
                    if (open) return;
                    setRemoving(null);
                    setPassword("");
                }}
                icon={Trash2}
                destructive
                title={t("profile.deleteThePasskey")}
                note={t("profile.itNoLongerSignsYouIn")}
                description={endsFactor ? t("profile.itIsYourLastOneSo") : undefined}
                confirmLabel={t("profile.deletePasskey")}
                isPending={busy}
                disabled={asksPassword && !password}
                onConfirm={() => void remove()}
            >
                {removing && <DialogItemList items={[{ name: removing.name || t("profile.unnamedPasskey"), icon: Fingerprint }]} />}
                {asksPassword && <SecretField label={t("profile.yourPassword")} value={password} onChange={setPassword} autoFocus />}
            </ConfirmDialog>
        </div>
    );
}
