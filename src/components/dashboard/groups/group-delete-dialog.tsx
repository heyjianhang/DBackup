"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { Trash } from "lucide-react";
import { toast } from "sonner";
import { deleteGroup } from "@/app/actions/auth/group";
import { ChoiceCards, type ModeOption } from "@/components/adapter/connection-mode-choice";
import { groupBeyond, type GroupViewer } from "@/components/dashboard/users/user-access";
import { NO_GROUP } from "@/components/dashboard/users/user-columns";
import { listed } from "@/components/dashboard/users/user-strip";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { GroupRow } from "@/services/user/groups-types";
import { countWord } from "./group-cells";
import { groupLine } from "./group-columns";

const log = logger.child({ component: "group-delete-dialog" });

/**
 * Where members can go: every other group of the tenant with what it lets them do, as far as it
 * may do no more than the viewer may, or none, which takes them out of the tenant.
 */
export function groupTargets(groups: GroupRow[], exceptId: string | null, viewer: GroupViewer, withNone = true, t = english): ModeOption[] {
    return [
        ...groups
            .filter((group) => group.id !== exceptId && !groupBeyond(group, viewer))
            .map((group) => ({ value: group.id, title: group.name, description: groupLine(group, t) })),
        ...(withNone ? [{ value: NO_GROUP, title: t("common.noGroup"), description: t("groups.theyLeaveTheTenantAndNo") }] : []),
    ];
}

interface GroupDeleteDialogProps {
    group: GroupRow;
    groups: GroupRow[];
    viewer: GroupViewer;
    onClose: () => void;
    onDeleted: () => void;
}

/**
 * Deletes a group of the tenant after asking. A group with members asks which group they move to,
 * so nobody is left without access by surprise, and the button waits for the pick. No group takes
 * them out of the tenant.
 */
export function GroupDeleteDialog({ group, groups, viewer, onClose, onDeleted }: GroupDeleteDialogProps) {
    const t = useTranslations();
    const [moveTo, setMoveTo] = useState("");
    const [pending, setPending] = useState(false);
    const members = group.members;
    const names = members.map((member) => member.name);

    const confirm = async () => {
        setPending(true);
        try {
            const result = await deleteGroup(group.id, members.length > 0 && moveTo !== NO_GROUP ? moveTo : null);
            if (result.success) {
                toast.success(members.length > 0 ? t("groups.deletedMoved", { name: group.name, countWord: countWord(members.length, "person", "people", t) }) : t("common.deleted", { name: group.name }));
                onDeleted();
                return;
            }
            toast.error(result.error || t("common.theGroupCouldNotBeDeleted"));
        } catch (error) {
            // Without the right to change groups the action throws instead of answering.
            log.warn("Deleting a group failed", { groupId: group.id }, wrapError(error));
            toast.error(t("common.theGroupCouldNotBeDeleted"));
        }
        setPending(false);
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            title={t("common.deleteApiKeyConfirmDialogs", { name: group.name })}
            note={t("restore.undo")}
            icon={Trash}
            description={
                members.length === 0
                    ? t("groups.nobodyIsInIt")
                    : t("groups.inItPickTheGroupThey", { listed: listed(names, t), inflection: members.length === 1 ? "is" : "are" })
            }
            confirmLabel={members.length > 0 ? t("groups.deleteAndMove", { countWord: countWord(members.length, "person", "people", t) }) : t("groups.deleteGroup")}
            destructive
            disabled={members.length > 0 && !moveTo}
            isPending={pending}
            onConfirm={confirm}
            className={members.length > 0 ? "sm:max-w-xl" : undefined}
        >
            {members.length > 0 && (
                <>
                    <DialogItemList items={members.map((member) => ({ name: member.name, detail: member.email }))} size="small" />
                    <div className="space-y-2">
                        <p className="text-sm font-medium">{t("groups.theyMoveTo")}</p>
                        <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-72">
                            <ChoiceCards value={moveTo} onValueChange={setMoveTo} options={groupTargets(groups, group.id, viewer, undefined, t)} aria-label={t("groups.theGroupTheyMoveTo")} />
                        </ScrollArea>
                        <p className="text-xs text-muted-foreground">{t("groups.theAuditLogKeepsTheGroup")}</p>
                    </div>
                </>
            )}
        </ConfirmDialog>
    );
}
