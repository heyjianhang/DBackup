"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ChoiceCards } from "@/components/adapter/connection-mode-choice";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { CredentialField } from "./credential-field";
import type { SshFieldState, SshKeySource } from "./ssh-key-payload";
import { SSH_KEY_TYPES, type SshKeyType } from "@/lib/core/credentials";

const localizedKeyTypeLabels = localized<Record<SshKeyType, string>>((t) => ({
    ed25519: t("settings.ed25519Recommended"),
    "rsa-4096": "RSA 4096",
    "ecdsa-p256": "ECDSA P-256",
    "ecdsa-p384": "ECDSA P-384",
}));

const localizedAuthMethods = localized((t) => [
    { value: "password", title: t("common.password"), description: t("settings.thePasswordOfTheSSHUser") },
    { value: "privateKey", title: t("common.privateKey"), description: t("settings.aKeyYouPasteOrDBackup") },
    { value: "agent", title: t("common.sSHAgent"), description: t("settings.theAgentRunningBesideDBackup") },
]);

const localizedKeySources = localized((t) => [
    { value: "paste", title: t("settings.useMyKey"), description: t("settings.pasteAKeyYouAlreadyHave") },
    { value: "generate", title: t("settings.generateOne"), description: t("settings.dBackupMakesAKeypairAndShows") },
]);

/** A pasted private key, masked like a password until its eye is pressed. */
function PrivateKeyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const t = useTranslations();
    const id = useId();
    const [shown, setShown] = useState(false);
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
                <Label htmlFor={id}>{t("common.privateKey")}</Label>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 text-muted-foreground"
                    aria-label={shown ? t("settings.hidePrivateKey") : t("settings.showPrivateKey")}
                    aria-pressed={shown}
                    onClick={() => setShown((current) => !current)}
                >
                    {shown ? <EyeOff /> : <Eye />}
                </Button>
            </div>
            <Textarea
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="h-16 resize-y font-mono text-xs field-sizing-fixed"
                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                autoComplete="off"
                spellCheck={false}
                style={!shown ? ({ WebkitTextSecurity: "disc", textSecurity: "disc" } as React.CSSProperties) : undefined}
            />
            {value.includes("BEGIN ENCRYPTED PRIVATE KEY") && (
                <p className="text-xs text-warning">{t("settings.thisKeyIsEncryptedSoIt")}</p>
            )}
        </div>
    );
}

/**
 * Payload fields of an `SSH_KEY` credential profile.
 *
 * The way to sign in and the source of the key change what the form asks for, so both are
 * cards rather than selects. Private-key auth can take a pasted key or ask DBackup to generate
 * one. The generate path sends a `generate` request instead of key material, so the private key
 * is created on the server and never reaches the browser.
 */
export function SshKeyFields({
    data,
    update,
    defaultComment,
}: {
    data: SshFieldState;
    update: (key: string, value: string) => void;
    /** Suggested key comment, derived from the profile name. */
    defaultComment: string;
}) {
    const t = useTranslations();
    const authType = data.authType ?? "password";
    const keySource = (data.keySource ?? "paste") as SshKeySource;
    const keyTypeId = useId();

    return (
        <div className="space-y-4">
            <CredentialField label={t("settings.username")} value={data.username ?? ""} onChange={(v) => update("username", v)} />

            <div className="space-y-2">
                <Label id={`${keyTypeId}-auth`}>{t("settings.signInWith")}</Label>
                <ChoiceCards
                    value={authType}
                    onValueChange={(value) => update("authType", value)}
                    options={localizedAuthMethods(t)}
                    aria-labelledby={`${keyTypeId}-auth`}
                    className="grid gap-2.5 sm:grid-cols-3"
                />
            </div>

            {authType === "password" && (
                <CredentialField label={t("common.password")} secret value={data.password ?? ""} onChange={(v) => update("password", v)} />
            )}

            {authType === "privateKey" && (
                <>
                    <div className="space-y-2">
                        <Label id={`${keyTypeId}-source`}>{t("common.key")}</Label>
                        <ChoiceCards
                            value={keySource}
                            onValueChange={(value) => update("keySource", value)}
                            options={localizedKeySources(t)}
                            aria-labelledby={`${keyTypeId}-source`}
                        />
                    </div>

                    {keySource === "paste" ? (
                        <>
                            <PrivateKeyField value={data.privateKey ?? ""} onChange={(v) => update("privateKey", v)} />
                            <CredentialField label={t("settings.keyPassphrase")} hint={t("common.optional")} secret value={data.passphrase ?? ""} onChange={(v) => update("passphrase", v)} />
                        </>
                    ) : (
                        <>
                            <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                                <div className="space-y-2">
                                    <Label htmlFor={keyTypeId}>{t("settings.keyType")}</Label>
                                    <Select value={data.keyType ?? "ed25519"} onValueChange={(v) => update("keyType", v)}>
                                        <SelectTrigger id={keyTypeId} className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {SSH_KEY_TYPES.map((type) => (
                                                <SelectItem key={type} value={type}>
                                                    {localizedKeyTypeLabels(t)[type]}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <CredentialField
                                    label={t("settings.comment")}
                                    hint={t("settings.inAuthorizedKeys")}
                                    value={data.keyComment ?? ""}
                                    onChange={(v) => update("keyComment", v)}
                                    placeholder={defaultComment}
                                />
                            </div>
                            <CredentialField label={t("settings.keyPassphrase")} hint={t("common.optional")} secret value={data.passphrase ?? ""} onChange={(v) => update("passphrase", v)} />
                            {data.passphrase && (
                                <p className="text-xs text-warning">
                                    {t("settings.aRsyncDestinationCannotUseA")}
                                </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                                {t("settings.theKeypairIsMadeOnThe")}
                            </p>
                        </>
                    )}
                </>
            )}
        </div>
    );
}
