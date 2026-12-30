"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { Power, PowerOff, Trash } from "lucide-react";
import { toast } from "sonner";
import { deleteSsoProvider, toggleSsoProvider } from "@/app/actions/auth/oidc";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DialogItemList, type DialogListItem } from "@/components/ui/confirm-dialog";
import { listWords } from "@/lib/auth/access-summary";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { SsoPerson, SsoProviderRow } from "@/services/sso/sso-providers-types";
import { onlyWayIn } from "./sign-in-cells";

const log = logger.child({ component: "sign-in-confirm-dialogs" });

const people = (count: number, t = english) => (count === 1 ? t("signin.1PersonIs") : t("signin.peopleAre", { count }));

/** A linked person with what they keep, or amber when this provider is their only way in. */
const itemOf = (person: SsoPerson, t = english): DialogListItem =>
    person.otherWays.length === 0
        ? { name: person.name, detail: t("signin.noOtherWayIn"), detailTone: "warning" }
        : { name: person.name, detail: t("signin.keeps", { listWords: listWords(person.otherWays) }) };

/** "Tom Weber and Sara Nguyen sign in only through it", or "Tom Weber signs". */
const onlyThrough = (locked: SsoPerson[], t = english) => t("signin.inOnlyThroughIt", { listWords: listWords(locked.map((person) => person.name)), inflection: locked.length === 1 ? "signs" : "sign" });

interface ToggleProps {
    provider: SsoProviderRow;
    onClose: () => void;
    onDone: () => void;
}

/** Switches a provider on or off right away, for the menus and for Disable instead. */
export async function toggleProvider(provider: SsoProviderRow, t = english): Promise<boolean> {
    const enabled = !provider.enabled;
    try {
        const result = await toggleSsoProvider(provider.id, enabled);
        if (!result.success) {
            toast.error(result.error || t("signin.theProviderCouldNotBeChanged"));
            return false;
        }
        toast.success(`${provider.name} ${enabled ? "enabled" : "disabled"}`);
        return true;
    } catch (error) {
        // Without the right to change the settings the actions throw instead of answering.
        log.warn("Switching a sign-in provider failed", { providerId: provider.providerId }, wrapError(error));
        toast.error(t("signin.theProviderCouldNotBeChanged"));
        return false;
    }
}

/** Asks before a provider is switched off while someone has no other way in, amber since it can be switched on again. */
export function SignInDisableDialog({ provider, onClose, onDone }: ToggleProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const locked = onlyWayIn(provider);

    const confirm = async () => {
        setPending(true);
        if (await toggleProvider(provider, t)) return onDone();
        setPending(false);
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={t("signin.disable", { name: provider.name })}
            note={t("signin.canBeSwitchedOnAgain")}
            description={t("signin.andCannotSignInWhileIt", { onlyThrough: onlyThrough(locked, t) })}
            icon={PowerOff}
            tone="warning"
            confirmLabel={t("signin.disableProvider")}
            isPending={pending}
            onConfirm={confirm}
            className="sm:max-w-xl"
        >
            <DialogItemList items={locked.map((item) => itemOf(item, t))} size="small" />
        </ConfirmDialog>
    );
}

interface DeleteProps {
    provider: SsoProviderRow;
    onClose: () => void;
    onDeleted: () => void;
    /** Switches it off instead, offered while it is on. */
    onDisabled?: () => void;
}

/** Asks before a provider is deleted, with everyone linked through it and who cannot sign in afterwards. */
export function SignInDeleteDialog({ provider, onClose, onDeleted, onDisabled }: DeleteProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const locked = onlyWayIn(provider);
    const linked = provider.linked.length;

    const confirm = async () => {
        setPending(true);
        try {
            const result = await deleteSsoProvider(provider.id);
            if (result.success) {
                toast.success(t("common.deleted", { name: provider.name }));
                return onDeleted();
            }
            toast.error(result.error || t("signin.theProviderCouldNotBeDeleted"));
        } catch (error) {
            log.warn("Deleting a sign-in provider failed", { providerId: provider.providerId }, wrapError(error));
            toast.error(t("signin.theProviderCouldNotBeDeleted"));
        }
        setPending(false);
    };

    const disableInstead = async () => {
        setPending(true);
        if (await toggleProvider(provider, t)) return onDisabled?.();
        setPending(false);
    };

    const description = linked === 0
        ? t("signin.nobodyIsLinkedToItSo")
        : t("signin.linkedToItAndLoseThe", { people: people(linked, t), detail: locked.length > 0 ? t("signin.andCannotSignInAfterwardsUntil", { onlyThrough: onlyThrough(locked, t) }) : t("signin.eachOfThemKeepsAnotherWay") });

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={t("common.deleteApiKeyConfirmDialogs", { name: provider.name })}
            note={t("restore.undo")}
            description={description}
            icon={Trash}
            destructive
            confirmLabel={t("signin.deleteProvider")}
            isPending={pending}
            onConfirm={confirm}
            className="sm:max-w-xl"
        >
            {linked > 0 && <DialogItemList items={provider.linked.map((item) => itemOf(item, t))} size="small" />}
            {provider.enabled && onDisabled && linked > 0 && (
                <div className="flex min-w-0 items-center gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs">
                    <Power className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{t("signin.disableItInsteadToKeepThe")}</span>
                    <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => void disableInstead()} disabled={pending}>
                        {t("signin.disableInstead")}
                    </Button>
                </div>
            )}
        </ConfirmDialog>
    );
}
