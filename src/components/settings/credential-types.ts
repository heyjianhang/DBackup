import { english, localized } from "@/i18n/translate";
import { Cloud, Mail, ShieldCheck, SquareTerminal, Ticket, User, Webhook, type LucideIcon } from "lucide-react";
import { getAdapterDefinition } from "@/lib/adapters/definitions";
import { ADAPTER_CREDENTIAL_REQUIREMENTS } from "@/lib/core/credential-requirements";
import type { CredentialType } from "@/lib/core/credentials";

export interface CredentialTypeInfo {
    /** The kind in the list and the head, like "SSH login". */
    title: string;
    /** For "New ..." and "Create ...", like "login" or "SSH login". */
    noun: string;
    /** What a profile of the kind holds, like "Key or password". */
    hint: string;
    icon: LucideIcon;
}

/** How each kind of credential profile is named and shown, wherever one is picked or created. */
export const localizedCredentialTypeInfo = localized<Record<CredentialType, CredentialTypeInfo>>((t) => ({
    USERNAME_PASSWORD: { title: t("settings.userAndPassword"), noun: t("settings.loginNoun"), hint: t("settings.userAndPassword"), icon: User },
    SSH_KEY: { title: t("common.sSHLogin"), noun: t("common.sSHLogin"), hint: t("settings.keyOrPassword"), icon: SquareTerminal },
    ACCESS_KEY: { title: t("settings.accessKey"), noun: t("settings.accessKeyCredentialTypes"), hint: t("settings.keyIDAndSecret"), icon: Cloud },
    OAUTH: { title: t("common.oAuthApp"), noun: t("common.oAuthApp"), hint: t("settings.clientIDAndSecret"), icon: ShieldCheck },
    TOKEN: { title: t("common.aPIToken"), noun: t("common.aPIToken"), hint: t("common.aPIToken"), icon: Ticket },
    SMTP: { title: t("common.sMTPLogin"), noun: t("common.sMTPLogin"), hint: t("settings.sMTPUserAndPassword"), icon: Mail },
    WEBHOOK: { title: "Webhook", noun: t("settings.webhookNoun"), hint: t("settings.uRLAndAuthHeader"), icon: Webhook },
}));
export const CREDENTIAL_TYPE_INFO = localizedCredentialTypeInfo(english);

/** The order of the list: databases and files first, then cloud storage, then notifications. */
export const CREDENTIAL_TYPE_ORDER: CredentialType[] = ["USERNAME_PASSWORD", "SSH_KEY", "ACCESS_KEY", "OAUTH", "TOKEN", "SMTP", "WEBHOOK"];

/**
 * The adapters that log in with a kind, by name, so the list says what each kind is for. Read
 * from the adapter declarations, so a new adapter shows up here without a change.
 */
export function servicesOf(type: CredentialType, t = english): string {
    const names = Object.entries(ADAPTER_CREDENTIAL_REQUIREMENTS)
        .filter(([, slots]) => slots.primary === type)
        .map(([id]) => getAdapterDefinition(id)?.name ?? id);
    // Databases and Docker hosts reach their server over SSH with the same kind.
    if (type === "SSH_KEY") names.push(t("settings.theSSHServerOfAnyConnection"));
    return names.join(", ");
}
