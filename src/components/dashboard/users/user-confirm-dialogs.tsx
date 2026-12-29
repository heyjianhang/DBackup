"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { LogOut, ShieldOff, Trash } from "lucide-react";
import { toast } from "sonner";
import { deleteUser } from "@/app/actions/auth/user";
import { resetUserTwoFactor, revokeUserSessions } from "@/app/actions/auth/user-security";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TrashConfirmDialog, toastMovedToTrash, useTrashUntil } from "@/components/ui/delete-mode";
import { useTrash } from "@/components/trash/use-trash";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { UserRow } from "@/services/user/users-types";
import { signOutLabel } from "./user-actions";

const log = logger.child({ component: "user-confirm-dialogs" });

export type UserConfirmKind = "delete" | "reset-2fa" | "sign-out";

interface Ask {
    title: string;
    note: string;
    description: string;
    confirm: string;
    icon: React.ComponentType<{ className?: string }>;
    run: () => Promise<{ success: boolean; error?: string }>;
    done: string;
}

const count = (value: number, one: string, many: string, t = english) => t.count(value, one, many);

function askFor(kind: Exclude<UserConfirmKind, "delete">, user: UserRow, t = english): Ask {
    switch (kind) {
        case "reset-2fa":
            return {
                title: t("users.reset2FAOf", { name: user.name }),
                note: t("users.theirAuthenticatorAppAndPasskeysAre"),
                description: t("users.theySignInWithThePassword"),
                confirm: t("users.reset2FA"),
                icon: ShieldOff,
                run: () => resetUserTwoFactor(user.id),
                done: t("users.2FAOfReset", { name: user.name }),
            };
        case "sign-out":
            return {
                title: user.isYou ? t("users.signOutYourOtherSessions") : t("common.signOutEverywhereAuditDetails", { name: user.name }),
                note: user.isYou ? t("common.thisBrowserStaysSignedIn") : t("common.everyBrowserHasToSignIn"),
                description: user.isYou
                    ? t("users.everyOtherBrowserYouSignedIn")
                    : t("users.atOnceTheirAPIKeysKeep", { count: count(user.sessions, "session ends", "sessions end", t) }),
                confirm: signOutLabel(user, t),
                icon: LogOut,
                run: () => revokeUserSessions(user.id),
                done: user.isYou ? t("users.yourOtherSessionsEnded") : t("common.isSignedOut", { name: user.name }),
            };
    }
}

interface UserConfirmDialogProps {
    kind: UserConfirmKind;
    user: UserRow;
    onClose: () => void;
    onDone: () => void;
    /** After Undo brought a deleted user back, to load the list again. */
    onRestored: () => void | Promise<void>;
}

/**
 * Asks before a user is deleted, loses the second factor or is signed out. A delete goes to
 * Recently deleted in amber unless it is ticked to go at once, the rest is red, since each takes
 * something away.
 */
export function UserConfirmDialog({ kind, onRestored, ...props }: UserConfirmDialogProps) {
    return kind === "delete" ? <UserDeleteDialog {...props} onRestored={onRestored} /> : <UserAskDialog kind={kind} {...props} />;
}

function UserDeleteDialog({ user, onClose, onDone, onRestored }: Omit<UserConfirmDialogProps, "kind">) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const trash = useTrash("user", onRestored);
    const until = useTrashUntil(trash.days);
    const keys = user.apiKeys > 0 ? t("users.andAPIKeys") : "";

    const remove = async (permanently: boolean) => {
        setPending(true);
        try {
            const result = await deleteUser(user.id, { permanently });
            if (result.success) {
                if (permanently) toast.success(t("common.deleted", { name: user.name }));
                else toastMovedToTrash(t("common.movedToRecentlyDeleted", { name: user.name }), trash.days, () => trash.undo([user.id]), t);
                onDone();
                return;
            }
            toast.error(result.error || t("common.thatDidNotWork"));
        } catch (error) {
            // Without the right to change users the action throws instead of answering.
            log.warn("Deleting a user failed", { userId: user.id }, wrapError(error));
            toast.error(t("common.thatDidNotWork"));
        }
        setPending(false);
    };

    return (
        <TrashConfirmDialog
            onOpenChange={(open) => !open && onClose()}
            icon={Trash}
            title={t("common.deleteApiKeyConfirmDialogs", { name: user.name })}
            note={t("users.theyCannotSignInWhileDeleted")}
            description={[
                t("users.theirSessionsEndAtOnce"),
                user.apiKeys > 0 ? t("users.andTheirWorking", { count: count(user.apiKeys, "API key stops", "API keys stop", t) }) : null,
            ].filter(Boolean).join(" ") + t("users.theAuditLogKeepsWhatThey")}
            confirmLabel={t("users.deleteUser")}
            days={trash.days}
            canDeletePermanently={trash.canDeletePermanently}
            subject={user.name}
            restoreLine={t("users.restoreThemUntilAndTheySign", { until, keys })}
            permanentLine={t("users.forAnAccountThatHasTo", { keys })}
            permanentNotice={t("users.isGoneAtOnceDBackupKeeps", { name: user.name })}
            isPending={pending}
            onConfirm={(permanently) => void remove(permanently)}
        />
    );
}

function UserAskDialog({ kind, user, onClose, onDone }: Omit<UserConfirmDialogProps, "kind" | "onRestored"> & { kind: Exclude<UserConfirmKind, "delete"> }) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);
    const ask = askFor(kind, user, t);

    const confirm = async () => {
        setPending(true);
        try {
            const result = await ask.run();
            if (result.success) {
                toast.success(ask.done);
                onDone();
                return;
            }
            toast.error(result.error || t("common.thatDidNotWork"));
        } catch (error) {
            // Without the right to change users the actions throw instead of answering.
            log.warn("A user action failed", { kind, userId: user.id }, wrapError(error));
            toast.error(t("common.thatDidNotWork"));
        }
        setPending(false);
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={ask.title}
            note={ask.note}
            description={ask.description}
            icon={ask.icon}
            confirmLabel={ask.confirm}
            destructive
            isPending={pending}
            onConfirm={confirm}
        />
    );
}
