"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import type { AdapterDefinition } from "@/lib/adapters/definitions";
import { ConfigField, ConfigSwitches, HostPortFields, LoginField, NameField, isBooleanSchema } from "./connection-form-fields";
import type { SectionId } from "./connection-form-layout";
import { EmailTagField } from "./email-tag-field";
import { notificationReachKeys } from "./notification-form-layout";
import type { ConnectionSectionProps } from "./use-connection-form";

/** Names that read better than the ones made from the keys. */
const localizedLabels = localized<Record<string, string>>((t) => ({
    secure: t("common.security"),
    contentType: t("adapter.contentType"),
    serverUrl: t("adapter.serverURL"),
    chatId: t("adapter.chatID"),
    messageThreadId: t("adapter.threadID"),
    accountSid: t("adapter.accountSID"),
    username: t("adapter.displayName"),
    avatarUrl: t("adapter.avatarURL"),
    iconEmoji: t("adapter.iconEmoji"),
    customHeaders: t("adapter.extraHeaders"),
    payloadTemplate: t("adapter.payloadTemplate"),
    parseMode: t("adapter.parseMode"),
    userKey: t("adapter.userKey"),
    failurePriority: t("adapter.failurePriority"),
    retry: t("adapter.retrySeconds"),
    expire: t("adapter.expireSeconds"),
}));

const localizedDescriptions = localized<Record<string, string>>((t) => ({
    secure: t("adapter.sTARTTLSOnPort587SuitsMost"),
    method: "",
    userKey: t("adapter.yourUserKeyOrTheKey"),
    device: t("adapter.leaveEmptyToReachEveryDevice"),
    failurePriority: t("adapter.emergencyRepeatsTheAlertUntilSomeone"),
    retry: t("adapter.howOftenAnEmergencyAlertRepeats"),
    expire: t("adapter.whenAnEmergencyAlertStopsRepeating"),
}));

const localizedSwitches = localized<Record<string, { title: string; description: string }>>((t) => ({
    disableNotification: { title: t("adapter.sendSilently"), description: t("adapter.telegramDeliversTheMessageWithoutA") },
}));

/** The login of each channel under the name its service gives it. */
const localizedLoginLabels = localized<Record<string, string>>((t) => ({
    gotify: t("adapter.appToken"),
    ntfy: t("adapter.accessToken"),
    pushover: t("common.aPIToken"),
    telegram: t("adapter.botToken"),
    "twilio-sms": t("adapter.authToken"),
    email: t("common.sMTPLogin"),
}));

function Field({ adapter, fieldKey }: { adapter: AdapterDefinition; fieldKey: string }) {
    const t = useTranslations();
    return <ConfigField adapter={adapter} fieldKey={fieldKey} label={localizedLabels(t)[fieldKey]} description={localizedDescriptions(t)[fieldKey]} />;
}

function ConnectionPart(props: ConnectionSectionProps) {
    const t = useTranslations();
    const { adapter } = props;
    const keys = notificationReachKeys(adapter);
    const webhook = adapter.credentials?.primary === "WEBHOOK";

    return (
        <>
            <NameField placeholder={t("adapter.opsChannel")} />
            {keys.map((key) => {
                if (key === "port" && keys.includes("host")) return null;
                if (key === "host" && keys.includes("port")) return <HostPortFields key={key} adapter={adapter} hostKey="host" portKey="port" hostLabel={t("adapter.sMTPHost")} />;
                return <Field key={key} adapter={adapter} fieldKey={key} />;
            })}
            <LoginField
                adapter={adapter}
                slot="primary"
                value={props.primaryCredentialId}
                onChange={props.onPrimaryChange}
                label={webhook ? "Webhook" : localizedLoginLabels(t)[adapter.id]}
            />
        </>
    );
}

function MessagePart({ adapter, keys }: { adapter: AdapterDefinition; keys: string[] }) {
    const t = useTranslations();
    const shape = adapter.configSchema.shape as Record<string, unknown>;
    return (
        <>
            {keys.filter((key) => !isBooleanSchema(shape[key])).map((key) =>
                // Email takes several recipients, each checked as it is added.
                adapter.id === "email" && key === "to" ? <EmailTagField key={key} /> : <Field key={key} adapter={adapter} fieldKey={key} />
            )}
            <ConfigSwitches adapter={adapter} keys={keys} copy={localizedSwitches(t)} />
        </>
    );
}

/** What one part of a notification form shows. */
export function NotificationSection({ id, keys, ...props }: ConnectionSectionProps & { id: SectionId; keys: string[] }) {
    if (id === "connection") return <ConnectionPart {...props} />;
    if (id === "message") return <MessagePart adapter={props.adapter} keys={keys} />;
    return null;
}

/** A notification part has nothing to test on its own. The whole channel is tested by sending a message. */
export function NotificationSectionAction() {
    return null;
}
