"use client";

import { useTranslations } from "@/i18n/client";
import { useId, useState } from "react";
import { Check, Copy, KeyRound, Loader2, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { updateOwnPassword } from "@/app/actions/auth/user";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Tone } from "@/components/ui/tone";
import { authClient } from "@/lib/auth/client";
import { passwordProblem, type PasswordOwner, type PasswordRules } from "@/lib/auth/password-policy";
import { COPY_FAILED, copyToClipboard } from "@/lib/clipboard";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn, formatTwoFactorCode } from "@/lib/utils";

const log = logger.child({ component: "security-dialogs" });

interface StepDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    tone: Tone;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    note: string;
    busy?: boolean;
    children: React.ReactNode;
    footer: React.ReactNode;
    onSubmit?: () => void;
}

/** A short dialog of the Security part: the tinted head, the fields, the buttons on their strip. */
export function StepDialog({ open, onOpenChange, tone, icon, title, note, busy = false, children, footer, onSubmit }: StepDialogProps) {
    return (
        <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
            <DialogContent tone={tone} showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-md")}>
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(event) => {
                        event.preventDefault();
                        onSubmit?.();
                    }}
                >
                    <DialogHead tone={tone} icon={icon}>
                        <DialogTitle className="text-base">{title}</DialogTitle>
                        <DialogDescription className={dialogNoteClass(tone)}>{note}</DialogDescription>
                    </DialogHead>
                    <div className="grid min-w-0 gap-4 px-5 py-4">{children}</div>
                    <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>{footer}</div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

interface SecretFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    autoFocus?: boolean;
    /** "new-password" for a new one, so a password manager offers to make it. */
    autoComplete?: string;
}

export function SecretField({ label, value, onChange, autoFocus = false, autoComplete = "current-password" }: SecretFieldProps) {
    const id = useId();
    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <Input id={id} type="password" value={value} autoFocus={autoFocus} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

function Pending({ busy }: { busy: boolean }) {
    return busy ? <Loader2 className="animate-spin" /> : null;
}

/** The backup codes, each in mono, with Copy for all of them. */
function BackupCodes({ codes }: { codes: string[] }) {
    const t = useTranslations();
    const [copied, setCopied] = useState(false);
    return (
        <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border bg-muted/40 p-3 font-mono text-sm">
                {codes.map((code) => <span key={code} className="text-center select-all">{code}</span>)}
            </div>
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start"
                onClick={() => {
                    void copyToClipboard(codes.join("\n")).then((done) => {
                        if (!done) {
                            toast.error(COPY_FAILED);
                            return;
                        }
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 2000);
                    });
                }}
            >
                {copied ? <Check /> : <Copy />}
                {t("profile.copyTheCodes")}
            </Button>
        </div>
    );
}

interface PasswordDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The rules of Settings > Passwords. */
    rules: PasswordRules;
    owner: PasswordOwner;
}

/**
 * Changes the password of the viewer with the current one. The rules tick off under the new one,
 * and Change password waits until every rule holds and both fields match.
 */
export function PasswordDialog({ open, onOpenChange, rules, owner }: PasswordDialogProps) {
    const t = useTranslations();
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [again, setAgain] = useState("");
    const [busy, setBusy] = useState(false);
    const mismatch = again.length > 0 && next !== again;
    const ready = current.length > 0 && passwordProblem(next, rules, owner) === null && next === again;

    const close = (value: boolean) => {
        if (!value) {
            setCurrent("");
            setNext("");
            setAgain("");
        }
        onOpenChange(value);
    };

    const submit = async () => {
        if (!ready) return;
        setBusy(true);
        try {
            const result = await updateOwnPassword(current, next);
            if (!result.success) {
                toast.error(result.error || t("profile.thePasswordCouldNotBeChanged"));
                return;
            }
            const ended = result.data?.signedOut ?? 0;
            toast.success(ended > 0 ? t("profile.passwordChangedOtherEnded", { ended, value: t.unit(ended, "session", "sessions") }) : t("profile.passwordChanged"));
            close(false);
        } catch (error) {
            log.warn("Changing the own password failed", {}, wrapError(error));
            toast.error(t("profile.thePasswordCouldNotBeChanged"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <StepDialog
            open={open}
            onOpenChange={close}
            tone="edit"
            icon={KeyRound}
            title={t("profile.changeYourPassword")}
            note={t("profile.withTheOneYouHaveNow")}
            busy={busy}
            onSubmit={() => void submit()}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={busy || !ready}>
                        <Pending busy={busy} />
                        {t("profile.changePassword")}
                    </Button>
                </>
            }
        >
            <SecretField label={t("profile.currentPassword")} value={current} onChange={setCurrent} autoFocus />
            <div className="grid gap-2">
                <SecretField label={t("profile.newPassword")} value={next} onChange={setNext} autoComplete="new-password" />
                <PasswordChecklist rules={rules} password={next} owner={owner} />
            </div>
            <div className="grid gap-2">
                <SecretField label={t("profile.newPasswordAgain")} value={again} onChange={setAgain} autoComplete="new-password" />
                {mismatch && <p className="text-xs text-destructive">{t("profile.theTwoDoNotMatch")}</p>}
            </div>
            <p className="text-xs text-muted-foreground">{t("profile.anAdminSetsTheseRulesUnder")}</p>
        </StepDialog>
    );
}

type OnStep = "password" | "scan" | "codes";

/** Turns the authenticator app on: the password, the code to scan, then the backup codes. */
export function TwoFactorOnDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
    const t = useTranslations();
    const [step, setStep] = useState<OnStep>("password");
    const [password, setPassword] = useState("");
    const [uri, setUri] = useState<string | null>(null);
    const [codes, setCodes] = useState<string[]>([]);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const codeId = useId();
    const key = uri ? new URL(uri).searchParams.get("secret") ?? "" : "";

    const close = (value: boolean) => {
        if (!value) {
            setStep("password");
            setPassword("");
            setUri(null);
            setCode("");
            if (step === "codes") onDone();
        }
        onOpenChange(value);
    };

    const start = async () => {
        setBusy(true);
        try {
            const result = await authClient.twoFactor.enable({ password });
            if (result.error) {
                toast.error(result.error.message || t("profile.theAuthenticatorAppCouldNotBe"));
                return;
            }
            // The authenticator app is the method asked for, the default, which alone answers with a URI and codes.
            const totp = result.data?.method === "totp" ? result.data : null;
            setUri(totp?.totpURI ?? null);
            setCodes(totp?.backupCodes ?? []);
            setStep("scan");
        } catch (error) {
            log.warn("Starting the authenticator app failed", {}, wrapError(error));
            toast.error(t("profile.theAuthenticatorAppCouldNotBe"));
        } finally {
            setBusy(false);
        }
    };

    const verify = async () => {
        setBusy(true);
        try {
            const result = await authClient.twoFactor.verifyTotp({ code });
            if (result.error) {
                toast.error(result.error.message || t("profile.thatCodeDoesNotFit"));
                return;
            }
            toast.success(t("profile.theAuthenticatorAppIsOn"));
            setStep("codes");
        } catch (error) {
            log.warn("Checking the first code failed", {}, wrapError(error));
            toast.error(t("profile.thatCodeDoesNotFit"));
        } finally {
            setBusy(false);
        }
    };

    const notes: Record<OnStep, string> = { password: t("profile.step1Of3"), scan: t("profile.step2Of3"), codes: t("profile.step3Of3") };
    const footer = {
        password: (
            <>
                <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>{t("common.cancel")}</Button>
                <Button type="submit" disabled={busy || !password}>
                    <Pending busy={busy} />
                    {t("common.continue")}
                </Button>
            </>
        ),
        scan: (
            <>
                <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>{t("common.cancel")}</Button>
                <Button type="submit" disabled={busy || code.length !== 6}>
                    <Pending busy={busy} />
                    {t("profile.turnOn")}
                </Button>
            </>
        ),
        codes: <Button type="button" onClick={() => close(false)}>{t("common.doneRunLogLines")}</Button>,
    }[step];

    return (
        <StepDialog
            open={open}
            onOpenChange={close}
            tone="create"
            icon={Smartphone}
            title={t("profile.turnOnTheAuthenticatorApp")}
            note={notes[step]}
            busy={busy}
            onSubmit={() => void (step === "password" ? start() : step === "scan" ? verify() : undefined)}
            footer={footer}
        >
            {step === "password" && (
                <>
                    <p className="text-sm text-muted-foreground">{t("profile.afterYourPasswordDBackupThenAsks")}</p>
                    <SecretField label={t("profile.yourPassword")} value={password} onChange={setPassword} autoFocus />
                </>
            )}
            {step === "scan" && uri && (
                <>
                    <div className="grid justify-items-center gap-2.5">
                        <div className="rounded-lg border bg-white p-2">
                            <QRCodeSVG value={uri} size={160} />
                        </div>
                        <p className="text-center text-sm text-muted-foreground">{t("profile.scanTheCodeWithTheApp")}</p>
                    </div>
                    {/* The whole key, in groups of four like the apps show it. The code above holds it anyway, so it is not hidden. */}
                    <div className="flex items-center gap-2 rounded-lg border bg-muted/40 py-1.5 pr-1.5 pl-3">
                        <code className="min-w-0 flex-1 font-mono text-sm tracking-wide break-words">{key.match(/.{1,4}/g)?.join(" ")}</code>
                        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => void copyToClipboard(key).then((copied) => (copied ? toast.success(t("profile.keyCopied")) : toast.error(COPY_FAILED)))} aria-label={t("profile.copyTheKey")}>
                            <Copy />
                        </Button>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor={codeId}>{t("profile.theCodeTheAppShows")}</Label>
                        <Input id={codeId} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className="text-center font-mono text-lg tracking-widest" value={code} onChange={(event) => setCode(formatTwoFactorCode(event.target.value))} autoFocus />
                    </div>
                </>
            )}
            {step === "codes" && (
                <>
                    <p className="text-sm text-muted-foreground">{t("profile.keepTheseCodesSomewhereSafeEach")}</p>
                    <BackupCodes codes={codes} />
                </>
            )}
        </StepDialog>
    );
}

/** Turns the authenticator app off with the password. */
export function TwoFactorOffDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
    const t = useTranslations();
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);

    const close = (value: boolean) => {
        if (!value) setPassword("");
        onOpenChange(value);
    };

    const submit = async () => {
        setBusy(true);
        try {
            const result = await authClient.twoFactor.disable({ password });
            if (result.error) {
                toast.error(result.error.message || t("profile.theAuthenticatorAppCouldNotBeSecurityDialogs"));
                return;
            }
            toast.success(t("profile.theAuthenticatorAppIsOff"));
            onDone();
            close(false);
        } catch (error) {
            log.warn("Turning the authenticator app off failed", {}, wrapError(error));
            toast.error(t("profile.theAuthenticatorAppCouldNotBeSecurityDialogs"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <ConfirmDialog
            open={open}
            onOpenChange={close}
            icon={ShieldOff}
            destructive
            title={t("profile.turnOffTheAuthenticatorApp")}
            note={t("profile.onlyYourPasswordProtectsTheAccount")}
            confirmLabel={t("profile.turnOff")}
            isPending={busy}
            disabled={!password}
            onConfirm={() => void submit()}
        >
            <SecretField label={t("profile.yourPassword")} value={password} onChange={setPassword} autoFocus />
        </ConfirmDialog>
    );
}

/** New backup codes for the authenticator app, which replace the ones before. */
export function BackupCodesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const t = useTranslations();
    const [password, setPassword] = useState("");
    const [codes, setCodes] = useState<string[] | null>(null);
    const [busy, setBusy] = useState(false);

    const close = (value: boolean) => {
        if (!value) {
            setPassword("");
            setCodes(null);
        }
        onOpenChange(value);
    };

    const submit = async () => {
        setBusy(true);
        try {
            const result = await authClient.twoFactor.generateBackupCodes({ password });
            if (result.error) {
                toast.error(result.error.message || t("profile.noNewCodesCouldBeMade"));
                return;
            }
            setCodes(result.data?.backupCodes ?? []);
        } catch (error) {
            log.warn("Making new backup codes failed", {}, wrapError(error));
            toast.error(t("profile.noNewCodesCouldBeMade"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <StepDialog
            open={open}
            onOpenChange={close}
            tone="warning"
            icon={ShieldCheck}
            title={t("profile.newBackupCodes")}
            note={codes ? t("profile.theCodesBeforeNoLongerWork") : t("profile.theyReplaceTheCodesYouHave")}
            busy={busy}
            onSubmit={() => void (codes ? close(false) : submit())}
            footer={codes ? (
                <Button type="submit">{t("common.doneRunLogLines")}</Button>
            ) : (
                <>
                    <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={busy || !password}>
                        <Pending busy={busy} />
                        {t("profile.makeNewCodes")}
                    </Button>
                </>
            )}
        >
            {codes ? (
                <>
                    <p className="text-sm text-muted-foreground">{t("profile.keepTheseCodesSomewhereSafeEach")}</p>
                    <BackupCodes codes={codes} />
                </>
            ) : (
                <SecretField label={t("profile.yourPassword")} value={password} onChange={setPassword} autoFocus />
            )}
        </StepDialog>
    );
}
