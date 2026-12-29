"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState, type ReactNode } from "react";
import { ShieldMinus, ShieldPlus } from "lucide-react";
import { toast } from "sonner";
import { setPlatformAdmin } from "@/app/actions/tenant/members";
import type { BackupAction } from "@/components/dashboard/storage/explorer/backup-actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";

/**
 * The platform admin role of an account, in one place for every page that gives or takes it: the
 * entry of a menu, the confirmation and the request. The pages show the role as the built-in
 * platform group Platform admin. The pick of the platform group in the panel of an account asks
 * with the same confirmation, and the menu entry stays a shortcut to it for a platform admin.
 */

const log = logger.child({ component: "platform-admin-role" });

/** "Make platform admin", or "No platform admin any more" for an account that is one, in the amber of a warning. */
export function platformAdminAction(isPlatformAdmin: boolean, onSelect: () => void, t = english): BackupAction {
    return isPlatformAdmin
        ? { id: "admin-off", label: t("platform.noPlatformAdminAnyMore"), icon: ShieldMinus, onSelect, tone: "warning" }
        : { id: "admin-on", label: t("platform.makePlatformAdmin"), icon: ShieldPlus, onSelect, tone: "warning" };
}

interface PlatformAdminConfirmDialogProps {
    /** The name of the account. */
    name: string;
    /** Makes the account a platform admin, or takes the role back. */
    on: boolean;
    /** The tenant the change is made from, which the account keeps, named in the words. */
    tenantName?: string;
    pending: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

/** Asks before an account becomes a platform admin or stops being one, in the tone of a warning. */
export function PlatformAdminConfirmDialog({ name, on, tenantName, pending, onClose, onConfirm }: PlatformAdminConfirmDialogProps) {
    const t = useTranslations();
    const common = { open: true, onOpenChange: (open: boolean) => !open && onClose(), isPending: pending, onConfirm, tone: "warning" as const };
    return on ? (
        <ConfirmDialog
            {...common}
            icon={ShieldPlus}
            title={t("platform.makeAPlatformAdmin", { name })}
            note={t("platform.opensEveryTenant")}
            description={t("platform.aPlatformAdminSeesAndChanges")}
            confirmLabel={t("platform.makePlatformAdmin")}
        />
    ) : (
        <ConfirmDialog
            {...common}
            icon={ShieldMinus}
            title={t("platform.takeThePlatformAdminRoleFrom", { name })}
            note={t("platform.keepsTheTenantsTheyAreA")}
            description={tenantName
                ? t("platform.keepsAndEveryOtherTenantThey", { name, tenantName })
                : t("platform.keepsEveryTenantTheyAreA", { name })}
            confirmLabel={t("platform.takeItBack")}
        />
    );
}

/** A change of the role someone asked for. */
export interface PlatformAdminChange {
    userId: string;
    name: string;
    on: boolean;
}

/**
 * Gives or takes the platform admin role after a confirmation: `ask` opens it, `dialog` is the
 * confirmation to render. The server refuses the own account and the last platform admin with a
 * reason, which shows as a toast.
 */
export function usePlatformAdminRole(onChanged: () => void): { ask: (change: PlatformAdminChange) => void; dialog: ReactNode } {
    const t = useTranslations();
    const [asked, setAsked] = useState<PlatformAdminChange | null>(null);
    const [pending, setPending] = useState(false);

    const confirm = async (change: PlatformAdminChange) => {
        setPending(true);
        try {
            const result = await setPlatformAdmin(change.userId, change.on);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            toast.success(change.on ? t("common.isAPlatformAdminNow", { name: change.name }) : t("common.isNoPlatformAdminAnyMore", { name: change.name }));
            setAsked(null);
            onChanged();
        } catch (error: unknown) {
            // Anyone but a platform admin is refused with a throw.
            log.warn("Changing a platform admin failed", { userId: change.userId }, wrapError(error));
            toast.error(t("platform.theRoleCouldNotBeChanged"));
        } finally {
            setPending(false);
        }
    };

    const dialog = asked ? (
        <PlatformAdminConfirmDialog
            name={asked.name}
            on={asked.on}
            pending={pending}
            onClose={() => !pending && setAsked(null)}
            onConfirm={() => void confirm(asked)}
        />
    ) : null;

    return { ask: setAsked, dialog };
}
