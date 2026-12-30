"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import Link from "next/link";
import { ArrowUpRight, KeyRound, ShieldCheck } from "lucide-react";
import { saveSignInSettingsAction } from "@/app/actions/settings/settings";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SettingsModel } from "@/services/system/settings-types";
import { LoginLookField } from "./login-look-field";
import { Field, PartFrame, SaveBar, useSettingsFrame, usePartSave, usePartValues } from "./settings-frame";
import { SESSION_CHOICES, changesOf, secondsText, withSaved } from "./settings-values";

export const localizedSignInFields = localized((t) => ({
    loginLook: { label: t("common.loginPage"), show: (look: string) => (look === "image" ? t("settings.yourOwnImage") : t("settings.dBackupLogos")) },
    sessionDuration: { label: t("settings.sessionsLast"), show: (item: number) => secondsText(item, t) },
    passkeyLogin: { label: t("common.signInWithAPasskey") },
} as const));
export const SIGN_IN_FIELDS = localizedSignInFields(english);

/** "Authentik and Pocket ID", or "Authentik, Keycloak and 2 more". */
function providerNames(names: string[], t = english): string {
    if (names.length <= 2) return names.join(t("common.and"));
    return t("common.andMore", { shown: names.slice(0, 2).join(", "), value: names.length - 2 });
}

/** What the login page shows, how long sessions last, the passkey button, the password switch of the container and the providers. */
export function SignInPart({ model }: { model: SettingsModel["signIn"] }) {
    const t = useTranslations();
    const { readOnly } = useSettingsFrame();
    const form = usePartValues("sign-in", { loginLook: model.loginLook, sessionDuration: model.sessionDuration, passkeyLogin: model.passkeyLogin });
    const save = usePartSave("sign-in");
    const { values, set } = form;
    const enabled = model.providers.filter((provider) => provider.enabled);
    // Off would leave nobody a way to sign in, so the switch stays on.
    const lastWayIn = model.passkeyIsLastWayIn && form.base.passkeyLogin;
    const passkeyError = save.errorOf("passkeyLogin");

    return (
        <>
            <PartFrame part="sign-in">
                <LoginLookField value={values.loginLook} onChange={(look) => set("loginLook", look)} image={model.loginImage} readOnly={readOnly} error={save.errorOf("loginLook") ?? undefined} />
                <fieldset disabled={readOnly} className="min-w-0 space-y-6">
                    <Field label={t("settings.sessionsLast")} setting="signin.sessions" hint={t("settings.howLongSomeoneStaysSignedInSignInPart")} error={save.errorOf("sessionDuration")}>
                        {(id) => (
                            <Select value={String(values.sessionDuration)} onValueChange={(seconds) => set("sessionDuration", Number(seconds))} disabled={readOnly}>
                                <SelectTrigger id={id} className="w-full sm:w-56">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {withSaved(SESSION_CHOICES, values.sessionDuration).map((seconds) => (
                                        <SelectItem key={seconds} value={String(seconds)}>
                                            {secondsText(seconds, t)}
                                            {seconds === 604800 ? t("settings.default") : ""}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>

                    <div className="space-y-2" data-setting="signin.passkey">
                        <SwitchList>
                            <SwitchRow
                                title={t("common.signInWithAPasskey")}
                                description={t("settings.thePasskeyButtonOnTheLoginSignInPart")}
                                checked={values.passkeyLogin}
                                onCheckedChange={(checked) => set("passkeyLogin", checked)}
                                disabled={lastWayIn}
                            />
                        </SwitchList>
                        {passkeyError ? (
                            <p className="text-xs text-destructive">{passkeyError}</p>
                        ) : (
                            lastWayIn && (
                                <p className="text-xs text-muted-foreground">
                                    {t("settings.itStaysOnWhileDISABLEEMAIL")}
                                </p>
                            )
                        )}
                    </div>
                </fieldset>

                <div data-setting="signin.password" className="flex items-center gap-3 rounded-lg border border-dashed px-4 py-3">
                    <KeyRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{t("settings.signInWithAPassword")}</p>
                        <p className="text-xs text-muted-foreground">
                            {model.emailLoginDisabledByEnv ? (
                                <>{t("settings.offThrough")} <code className="font-mono text-[11px]">DISABLE_EMAIL_LOGIN</code> {t("settings.onTheContainerNewUsersAnd")}</>
                            ) : (
                                <>{t("settings.on")} <code className="font-mono text-[11px]">DISABLE_EMAIL_LOGIN</code> {t("settings.onTheContainerTurnsItOff")}</>
                            )}
                        </p>
                    </div>
                    <Badge variant="outline" className={model.emailLoginDisabledByEnv ? "text-muted-foreground" : "border-success/30 bg-success/10 text-success"}>
                        {model.emailLoginDisabledByEnv ? t("common.off") : t("common.onState")}
                    </Badge>
                </div>

                <div data-setting="signin.providers" className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3">
                    <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{t("common.signInProviders")}</p>
                        <p className="text-xs text-muted-foreground">
                            {model.providers.length === 0
                                ? t("settings.noneYetOnlyAPlatformAdmin")
                                : t("settings.theyAreSetUpUnderUsers", { value: providerNames(enabled.map((provider) => provider.name), t) || t("common.noneOn"), detail: enabled.length < model.providers.length ? t("common.offSignInPart", { count: model.providers.length - enabled.length }) : "" })}
                        </p>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/dashboard/users?tab=sso">
                            <ArrowUpRight />
                            {t("common.open")}
                        </Link>
                    </Button>
                </div>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, localizedSignInFields(t), t)}
                saving={save.saving}
                onDiscard={() => {
                    form.discard();
                    save.clearProblem();
                }}
                onSave={() => save.run(() => saveSignInSettingsAction(values), form.commit)}
            />
        </>
    );
}
