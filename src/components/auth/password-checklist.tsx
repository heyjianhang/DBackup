"use client";

import { passwordRule } from "@/i18n/password";
import { useTranslations } from "@/i18n/client";
import { Circle, CircleCheck } from "lucide-react";
import { checkPassword, type PasswordOwner, type PasswordRules } from "@/lib/auth/password-policy";
import { cn } from "@/lib/utils";

interface PasswordChecklistProps {
    rules: PasswordRules;
    password: string;
    /** Whose password it is, for the rule that it may not hold their name or email. */
    owner?: PasswordOwner;
    className?: string;
}

/**
 * What a new password needs under its field, one line per rule of Settings > Passwords, ticked in
 * green once it holds. The length says how far it is while it is too short.
 */
export function PasswordChecklist({ rules, password, owner, className }: PasswordChecklistProps) {
    const t = useTranslations();
    return (
        <ul aria-label={t("auth.whatThePasswordNeeds")} className={cn("grid gap-x-4 gap-y-1.5 sm:grid-cols-2", className)}>
            {checkPassword(password, rules, owner).map((check) => (
                <li key={check.id} className={cn("flex min-w-0 items-center gap-1.5 text-xs", check.met ? "text-foreground" : "text-muted-foreground")}>
                    {check.met ? (
                        <CircleCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                    ) : (
                        <Circle className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                    )}
                    <span>
                        {passwordRule(check, rules, t)}
                        {check.id === "length" && !check.met && password.length > 0 && t("auth.now", { count: password.length })}
                    </span>
                    <span className="sr-only">{check.met ? t("common.done") : t("auth.stillMissing")}</span>
                </li>
            ))}
        </ul>
    );
}
