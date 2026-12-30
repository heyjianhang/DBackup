"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useEffect, useId, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { createGroup, updateGroup } from "@/app/actions/auth/group";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogBackButton, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PermissionEditor } from "@/components/permissions/permission-editor";
import type { GroupViewer } from "@/components/dashboard/users/user-access";
import { listed } from "@/components/dashboard/users/user-strip";
import { useTenantView } from "@/components/tenant/tenant-view";
import { grantableIn, lockedFor } from "@/lib/auth/group-caps";
import { freeGroupName } from "@/lib/auth/group-templates";
import { areaChanges, describeChange, knownPermissions, PERMISSION_AREAS } from "@/lib/auth/permission-areas";
import { AVAILABLE_PERMISSIONS } from "@/lib/auth/permissions";
import { HOME_TENANT_ID } from "@/lib/tenant/home";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { GroupRow } from "@/services/user/groups-types";
import { TOTAL_PERMISSIONS } from "./group-cells";
import { GroupStart, type GroupStartChoice } from "./group-start";

const log = logger.child({ component: "group-form-dialog" });

export type GroupFormMode = { kind: "create" } | { kind: "edit"; group: GroupRow } | { kind: "duplicate"; group: GroupRow };

interface GroupFormDialogProps {
    open: boolean;
    mode: GroupFormMode;
    /** Every group, to copy one and to keep the names apart. */
    groups: GroupRow[];
    /** Who edits, whose permissions are all a group may get from them. */
    viewer: GroupViewer;
    onOpenChange: (open: boolean) => void;
    onSaved: () => void;
}

/**
 * New group, Duplicate and Edit. New group starts with the choice of a template, a copy or
 * Custom as step 1 of 2, and every way ends in the same editor, which Duplicate and Edit open
 * right away.
 */
export function GroupFormDialog({ open, mode, groups, viewer, onOpenChange, onSaved }: GroupFormDialogProps) {
    const [start, setStart] = useState<GroupStartChoice | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) setStart(mode.kind === "duplicate" ? { kind: "copy", group: mode.group } : null);
    }, [open, mode]);

    const editing = mode.kind === "edit";
    const onEditor = editing || start !== null;
    // A new pick starts a fresh editor, the same pick keeps what was typed.
    const editorKey = editing ? `edit-${mode.group.id}` : start ? `${start.kind}-${start.kind === "template" ? start.template.id : start.kind === "copy" ? start.group.id : "custom"}` : "start";

    return (
        <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
            <DialogContent tone={editing ? "edit" : "create"} showCloseButton={false} className={cn(DIALOG_SURFACE, onEditor ? "h-[95dvh] sm:h-auto sm:max-w-4xl" : "sm:max-w-2xl")}>
                {onEditor ? (
                    <EditorForm
                        key={editorKey}
                        mode={mode}
                        start={start}
                        groups={groups}
                        viewer={viewer}
                        onBack={mode.kind === "create" ? () => setStart(null) : undefined}
                        onClose={() => onOpenChange(false)}
                        onSaved={onSaved}
                        onSavingChange={setSaving}
                    />
                ) : (
                    <GroupStart groups={groups} onPick={setStart} />
                )}
            </DialogContent>
        </Dialog>
    );
}

interface EditorFormProps {
    mode: GroupFormMode;
    start: GroupStartChoice | null;
    groups: GroupRow[];
    viewer: GroupViewer;
    onBack?: () => void;
    onClose: () => void;
    onSaved: () => void;
    onSavingChange: (saving: boolean) => void;
}

/** What the editor starts with: the group itself, a template, a copy or nothing. */
function initialOf(mode: GroupFormMode, start: GroupStartChoice | null, taken: string[], t = english) {
    if (mode.kind === "edit") return { name: mode.group.name, permissions: mode.group.permissions };
    if (start?.kind === "template") return { name: freeGroupName(start.template.groupName, taken), permissions: start.template.permissions };
    if (start?.kind === "copy") {
        const permissions = start.group.superAdmin ? AVAILABLE_PERMISSIONS.map((permission) => permission.id) : start.group.permissions;
        return { name: freeGroupName(t("common.copyApiKeyFormDialog", { name: start.group.name }), taken), permissions };
    }
    return { name: "", permissions: [] as string[] };
}

/**
 * The second step: the name and the permissions, saved as a new group or into the one being
 * edited. It offers what a group of the open tenant may hold, without the settings of the instance
 * outside the home tenant, and locks what the viewer may not do themselves. A template or a copy
 * starts without what the viewer may not give.
 */
function EditorForm({ mode, start, groups, viewer, onBack, onClose, onSaved, onSavingChange }: EditorFormProps) {
    const t = useTranslations();
    const group = mode.kind === "edit" ? mode.group : null;
    const { activeTenantId } = useTenantView();
    const tenantId = activeTenantId ?? HOME_TENANT_ID;
    const areas = useMemo(
        () => (tenantId === HOME_TENANT_ID ? PERMISSION_AREAS : PERMISSION_AREAS.filter((area) => area.permissions.every((permission) => grantableIn(permission.id, tenantId)))),
        [tenantId]
    );
    const taken = useMemo(() => groups.filter((entry) => entry.id !== group?.id).map((entry) => entry.name), [groups, group]);
    const initial = useMemo(() => {
        const base = initialOf(mode, start, taken, t);
        if (mode.kind === "edit") return base;
        const givable = base.permissions.filter((permission) => grantableIn(permission, tenantId) && lockedFor(viewer, permission) === null);
        return { ...base, permissions: givable, trimmed: givable.length < base.permissions.length };
    }, [mode, start, taken, tenantId, viewer, t]);
    const [name, setName] = useState(initial.name);
    const [held, setHeld] = useState<Set<string>>(() => new Set(knownPermissions(initial.permissions)));
    const [problem, setProblem] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const before = useMemo(() => new Set(knownPermissions(initial.permissions)), [initial]);
    const changes = useMemo(() => areaChanges(before, held), [before, held]);
    const renamed = group !== null && name.trim() !== group.name;
    const unchanged = group !== null && !renamed && changes.length === 0;
    const tone = group ? "edit" : "create";
    const members = group?.members ?? [];

    const summary = group
        ? unchanged
            ? t("common.noChangesYet")
            : [t("common.changed"), [...(renamed ? [t("common.theName")] : []), ...changes.map((change) => describeChange(change, before, held))].join(", ")].join(" ")
        : t("common.ofPermissions", { size: held.size, PERMISSIONS: TOTAL_PERMISSIONS });

    const busy = (next: boolean) => {
        setSaving(next);
        onSavingChange(next);
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return setProblem(t("common.giveTheGroupAName"));
        if (taken.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) return setProblem(t("groups.aGroupByThisNameExists"));
        if (unchanged) return onClose();

        busy(true);
        try {
            const permissions = [...held];
            const result = group
                ? await updateGroup(group.id, { name: trimmed, permissions })
                : await createGroup({ name: trimmed, permissions, ...(start?.kind === "template" ? { template: start.template.id } : {}) });
            if (result.success) {
                toast.success(group ? t("common.saved", { trimmed }) : t("common.created", { trimmed }));
                busy(false);
                onSaved();
                onClose();
                return;
            }
            toast.error(result.error || t("common.theGroupCouldNotBeSaved"));
        } catch (error) {
            // Without the right to change groups the actions throw instead of answering.
            log.warn("Saving a group failed", { groupId: group?.id }, wrapError(error));
            toast.error(t("common.theGroupCouldNotBeSaved"));
        }
        busy(false);
    };

    // A change reaches every member of the group at once.
    const note = group
        ? t("groups.aChangeAppliesAtOnceTo")
        : start?.kind === "template"
          ? t("common.startsAsWithNobodyInIt", { label: start.template.label, detail: "trimmed" in initial && initial.trimmed ? t("common.withoutWhatYouMayNotGive") : "" })
          : start?.kind === "copy"
            ? t("groups.startsAsACopyOfWith", { name: start.group.name, detail: "trimmed" in initial && initial.trimmed ? t("common.withoutWhatYouMayNotGive") : "" })
            : t("groups.startsWithNoPermissionAndNobody");

    return (
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogHead
                tone={tone}
                icon={group ? Pencil : Plus}
                action={onBack && (
                    <DialogBackButton onClick={onBack} disabled={saving}>
                        {t("common.changeStart")}
                    </DialogBackButton>
                )}
            >
                <DialogTitle className="truncate text-base">{group ? t("common.editConnectionForm", { noun: group.name }) : t("common.newGroup")}</DialogTitle>
                <DialogDescription className={dialogNoteClass(tone)}>{note}</DialogDescription>
            </DialogHead>

            {/* A phone gives the editor all the height the head and the foot leave. From sm up it keeps one
                height, so switching areas does not make the dialog jump. */}
            <div className="flex min-h-0 flex-1 flex-col sm:h-[min(38rem,calc(95dvh-9.5rem))] sm:flex-none">
                <PermissionEditor
                    fields={
                        <NameField
                            value={name}
                            onChange={(next) => {
                                setName(next);
                                setProblem(null);
                            }}
                            error={problem}
                            placeholder={t("groups.likeOperators")}
                        />
                    }
                    held={held}
                    onHeldChange={setHeld}
                    areas={areas}
                    lockedReason={(permission) => lockedFor(viewer, permission)}
                    changedAreas={group ? new Set(changes.map((change) => change.area.id)) : undefined}
                    note={members.length > 0 && (
                        <div className="flex gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs">
                            <Users className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span>
                                {t("users.groupChangesApply", { names: listed(members.map((member) => member.name), t), inflection: members.length === 1 ? "gets" : "get" })}
                            </span>
                        </div>
                    )}
                />
            </div>

            {/* On a phone the summary takes a line of its own above the buttons. */}
            <div className={cn(DIALOG_FOOTER, "flex flex-col gap-2 sm:flex-row sm:items-center")}>
                <span className="min-w-0 truncate text-xs text-muted-foreground sm:mr-auto" title={summary}>
                    {!group && onBack ? t("common.step2Of2", { summary }) : summary}
                </span>
                <div className="flex shrink-0 items-center justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={saving || unchanged}>
                        {saving && <Loader2 className="animate-spin" />}
                        {group ? t("jobs.save") : t("common.createGroup")}
                    </Button>
                </div>
            </div>
        </form>
    );
}

/** The name of what the editor makes, the field above its areas. */
export function NameField({ value, onChange, error, placeholder }: { value: string; onChange: (value: string) => void; error: string | null; placeholder: string }) {
    const t = useTranslations();
    const id = useId();
    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{t("common.name")}</Label>
            <Input
                id={id}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                maxLength={100}
                autoComplete="off"
                placeholder={placeholder}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-message` : undefined}
            />
            {error && <p id={`${id}-message`} className="text-sm text-destructive">{error}</p>}
        </div>
    );
}
