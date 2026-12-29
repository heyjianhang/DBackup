"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { RefreshCw, Trash } from "lucide-react";
import { toast } from "sonner";
import { deleteApiKey, rotateApiKey } from "@/app/actions/auth/api-key";
import { FactList } from "@/components/adapter/connection-details-sections";
import { Notice } from "@/components/dashboard/storage/restore/restore-parts";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateDisplay } from "@/components/utils/date-display";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { ApiKeyRow } from "@/services/auth/api-keys-types";
import type { CreatedKey } from "./api-key-created-dialog";

const log = logger.child({ component: "api-key-confirm-dialogs" });

/** Used within this counts as in use right now. */
const IN_USE_MS = 60 * 60_000;

const inUse = (key: ApiKeyRow, now: number) => key.lastUsedAt !== null && now - Date.parse(key.lastUsedAt) <= IN_USE_MS;

/** When the key was last used and what it started then, who it acts as and when it was made. */
function facts(key: ApiKeyRow, t = english) {
    return [
        {
            label: t("apikeys.lastUsed"),
            value: key.lastUsedAt ? (
                <>
                    <RelativeTime date={key.lastUsedAt} />
                    {key.lastRun?.job && t("apikeys.startedApiKeyConfirmDialogs", { job: key.lastRun.job })}
                </>
            ) : (
                "never"
            ),
        },
        { label: t("apikeys.actsAs"), value: key.isMine ? `${key.owner.name} (you)` : key.owner.name },
        { label: t("common.made"), value: <DateDisplay date={key.createdAt} format="P" /> },
    ];
}

interface RotateProps {
    apiKey: ApiKeyRow;
    now: number;
    onClose: () => void;
    /** Gets the new secret, to show it once. */
    onRotated: (created: CreatedKey) => void;
}

/** Asks before a key gets a new secret, amber since whatever uses it fails until it has the new one. */
export function ApiKeyRotateDialog({ apiKey, now, onClose, onRotated }: RotateProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);

    const confirm = async () => {
        setPending(true);
        try {
            const result = await rotateApiKey(apiKey.id);
            if (result.success && result.data) {
                onRotated({ name: apiKey.name, rawKey: result.data.rawKey, templateId: null, permissions: apiKey.effective, rotated: true });
                return;
            }
            toast.error(result.error || t("apikeys.theKeyCouldNotBeRotated"));
        } catch (error) {
            // Without the right to change API keys the actions throw instead of answering.
            log.warn("Rotating an API key failed", { apiKeyId: apiKey.id }, wrapError(error));
            toast.error(t("apikeys.theKeyCouldNotBeRotated"));
        }
        setPending(false);
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={t("apikeys.rotateApiKeyConfirmDialogs", { name: apiKey.name })}
            note={t("apikeys.theOldSecretStopsWorkingAt")}
            description={t("apikeys.getsANewSecretTheOld", { name: apiKey.name })}
            icon={RefreshCw}
            tone="warning"
            confirmLabel={t("apikeys.rotateKey")}
            isPending={pending}
            onConfirm={confirm}
            className="sm:max-w-xl"
        >
            <FactList facts={facts(apiKey, t)} columns={1} />
            {inUse(apiKey, now) && (
                <Notice tone="warning">{t("apikeys.itIsInUseRightNow")}</Notice>
            )}
        </ConfirmDialog>
    );
}

interface DeleteProps {
    apiKey: ApiKeyRow;
    now: number;
    onClose: () => void;
    onDeleted: () => void;
}

/** Asks before a key is deleted. */
export function ApiKeyDeleteDialog({ apiKey, now, onClose, onDeleted }: DeleteProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);

    const confirm = async () => {
        setPending(true);
        try {
            const result = await deleteApiKey(apiKey.id);
            if (result.success) {
                toast.success(t("common.deleted", { name: apiKey.name }));
                onDeleted();
                return;
            }
            toast.error(result.error || t("common.theKeyCouldNotBeDeleted"));
        } catch (error) {
            log.warn("Deleting an API key failed", { apiKeyId: apiKey.id }, wrapError(error));
            toast.error(t("common.theKeyCouldNotBeDeleted"));
        }
        setPending(false);
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={t("common.deleteApiKeyConfirmDialogs", { name: apiKey.name })}
            note={t("restore.undo")}
            description={t("apikeys.whateverUsesItIsRefusedFrom")}
            icon={Trash}
            destructive
            confirmLabel={t("common.deleteKey")}
            isPending={pending}
            onConfirm={confirm}
            className="sm:max-w-xl"
        >
            <FactList facts={facts(apiKey, t)} columns={1} />
            {inUse(apiKey, now) && apiKey.state === "enabled" && (
                <Notice tone="warning">{t("apikeys.itIsInUseRightNowApiKeyConfirmDialogs")}</Notice>
            )}
        </ConfirmDialog>
    );
}
