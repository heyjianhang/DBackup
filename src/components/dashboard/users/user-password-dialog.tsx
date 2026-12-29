"use client";

import { localizedPasswordProblem } from "@/i18n/password";
import { useTranslations } from "@/i18n/client";
import { useId, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { setUserPassword } from "@/app/actions/auth/user-security";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { PasswordRules } from "@/lib/auth/password-policy";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { UserRow } from "@/services/user/users-types";
import { hasPassword } from "./user-actions";
import { PasswordField } from "./user-password-field";

const log = logger.child({ component: "user-password-dialog" });

interface UserPasswordDialogProps {
    user: UserRow;
    /** The rules of Settings > Passwords, null while they load. */
    rules: PasswordRules | null;
    onClose: () => void;
    onDone: () => void;
}

/**
 * Sets a new password for another user, like when they lost theirs. It signs them out everywhere
 * unless that is turned off, so the old password stops working at once. A user who signs in only
 * with SSO gets a password as a second way in.
 */
export function UserPasswordDialog({ user, rules, onClose, onDone }: UserPasswordDialogProps) {
    const t = useTranslations();
    const [password, setPassword] = useState("");
    const [signOut, setSignOut] = useState(true);
    const [problem, setProblem] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const fieldId = useId();
    const had = hasPassword(user);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        const broken = password ? rules && localizedPasswordProblem(password, rules, user, t) : t("users.enterAPasswordOrClickGenerate");
        if (broken) return setProblem(broken);
        setSaving(true);
        try {
            const result = await setUserPassword(user.id, { password, signOut });
            if (result.success) {
                const ended = result.data?.signedOut ?? 0;
                toast.success(ended > 0 ? t("users.newPasswordSetEnded", { ended, value: t.unit(ended, "session", "sessions") }) : t("users.newPasswordSet"));
                onDone();
                return;
            }
            toast.error(result.error || t("users.thePasswordCouldNotBeSet"));
        } catch (error) {
            log.warn("Setting a password failed", { userId: user.id }, wrapError(error));
            toast.error(t("users.thePasswordCouldNotBeSet"));
        }
        setSaving(false);
    };

    return (
        <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
            <DialogContent tone="edit" showCloseButton={false} className={DIALOG_SURFACE}>
                <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
                    <DialogHead tone="edit" icon={KeyRound}>
                        <DialogTitle className="truncate text-base">{had ? t("users.newPasswordFor", { name: user.name }) : t("users.aPasswordFor", { name: user.name })}</DialogTitle>
                        <DialogDescription className={dialogNoteClass("edit")}>
                            {had ? t("users.theOldOneStopsWorking") : t("users.aSecondWayInBesidesSingle")}
                        </DialogDescription>
                    </DialogHead>

                    <div className="space-y-5 p-5">
                        <div className="space-y-2">
                            <Label htmlFor={fieldId}>{t("common.password")}</Label>
                            <PasswordField
                                id={fieldId}
                                value={password}
                                onChange={(value) => {
                                    setPassword(value);
                                    setProblem(null);
                                }}
                                aria-invalid={problem ? true : undefined}
                                aria-describedby={`${fieldId}-hint`}
                                rules={rules}
                                owner={user}
                            />
                            {rules && <PasswordChecklist rules={rules} password={password} owner={user} className="py-0.5" />}
                            {problem ? (
                                <p id={`${fieldId}-hint`} className="text-sm text-destructive">{problem}</p>
                            ) : (
                                <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">
                                    {t("users.handItToThemTheyChangeUserPasswordDialog")}
                                </p>
                            )}
                        </div>
                        {user.sessions > 0 && (
                            <SwitchList>
                                <SwitchRow
                                    title={t("users.signThemOutEverywhere")}
                                    description={t("users.inAgainWithTheNewPassword", { sessions: user.sessions, inflection: user.sessions === 1 ? "browser signs" : "browsers sign" })}
                                    checked={signOut}
                                    onCheckedChange={setSignOut}
                                />
                            </SwitchList>
                        )}
                    </div>

                    <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                        <DialogClose asChild>
                            <Button type="button" variant="ghost" disabled={saving}>{t("common.cancel")}</Button>
                        </DialogClose>
                        <Button type="submit" disabled={saving}>
                            {saving && <Loader2 className="animate-spin" />}
                            {t("users.setPassword")}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
