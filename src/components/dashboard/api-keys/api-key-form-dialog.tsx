"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, UserRound } from "lucide-react";
import { toast } from "sonner";
import { createApiKey, updateApiKey } from "@/app/actions/auth/api-key";
import { TOTAL_PERMISSIONS } from "@/components/dashboard/groups/group-cells";
import { NameField } from "@/components/dashboard/groups/group-form-dialog";
import { PermissionEditor } from "@/components/permissions/permission-editor";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogBackButton, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { apiKeyTemplate, type ApiKeyTemplate } from "@/lib/auth/api-key-templates";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { freeGroupName } from "@/lib/auth/group-templates";
import { areaChanges, describeChange, keyAreas, knownKeyPermissions } from "@/lib/auth/permission-areas";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { HOME_TENANT_ID } from "@/lib/tenant/home";
import { useTenantView } from "@/components/tenant/tenant-view";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { ApiKeyRow } from "@/services/auth/api-keys-types";
import { mayChangeKey } from "./api-key-actions";
import { ApiKeyCreatedDialog, type CreatedKey } from "./api-key-created-dialog";
import { expiryOf, ExpiryField, type ExpiryChoice } from "./api-key-expiry-field";
import { ApiKeyStart, type ApiKeyStartChoice } from "./api-key-start";

const log = logger.child({ component: "api-key-form-dialog" });

export type ApiKeyFormMode = { kind: "create" } | { kind: "edit"; key: ApiKeyRow };

/** The areas of the home tenant's rights of the platform, offered only to an owner who holds one of them. */
const OWNER_ONLY_AREAS = new Set(["platform-tenants", "platform-accounts"]);

/** The rights of the Sharing area of a key. */
const SHARING_RIGHTS: readonly string[] = [PERMISSIONS.PLATFORM.SHARING_READ, PERMISSIONS.PLATFORM.SHARING_WRITE];

/**
 * Whether the editor of a key offers the Sharing area: in a tenant that shares databases while
 * there is another tenant to share with, or while the key holds one of its rights already, so a
 * save keeps what the key holds instead of dropping it.
 */
export function keyOffersSharing(tenantShares: boolean, tenantCount: number, held: readonly string[]): boolean {
    return (tenantShares && tenantCount > 1) || held.some((permission) => SHARING_RIGHTS.includes(permission));
}

interface ApiKeyFormDialogProps {
    open: boolean;
    mode: ApiKeyFormMode;
    /** Every key, to copy one and to keep the names apart. */
    keys: ApiKeyRow[];
    /** What the viewer may do, the most a key they make or change may get. */
    viewerPermissions: readonly string[];
    /** A platform admin changes what any key may do, anyone else only renames or shortens a key of someone else. */
    viewerIsPlatformAdmin?: boolean;
    onOpenChange: (open: boolean) => void;
    onSaved?: () => void;
    /** Opens the editor right away with a task and a name, like the Setup of the API trigger. */
    preset?: { templateId: ApiKeyTemplate["id"]; name: string };
    /** Gets the new key, instead of the dialog that shows it once, for a caller that shows it itself. */
    onCreated?: (created: CreatedKey) => void;
}

/**
 * New API key and Edit. New API key starts with the choice of a task, a copy or Custom as step 1
 * of 2, and every way ends in the same editor as the groups, with the name and when the key runs
 * out. A new key shows its secret once after that.
 */
export function ApiKeyFormDialog({ open, mode, keys, viewerPermissions, viewerIsPlatformAdmin = false, onOpenChange, onSaved, preset, onCreated }: ApiKeyFormDialogProps) {
    const [start, setStart] = useState<ApiKeyStartChoice | null>(null);
    const [saving, setSaving] = useState(false);
    const [created, setCreated] = useState<CreatedKey | null>(null);

    const presetId = preset?.templateId;
    useEffect(() => {
        if (!open) return;
        const template = presetId ? apiKeyTemplate(presetId) : undefined;
        setStart(template ? { kind: "template", template } : null);
    }, [open, presetId]);

    const editing = mode.kind === "edit";
    const onEditor = editing || start !== null;
    const editorKey = editing
        ? `edit-${mode.key.id}`
        : start ? `${start.kind}-${start.kind === "template" ? start.template.id : start.kind === "copy" ? start.key.id : "custom"}` : "start";

    return (
        <>
            <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
                <DialogContent tone={editing ? "edit" : "create"} showCloseButton={false} className={cn(DIALOG_SURFACE, onEditor ? "h-[95dvh] sm:h-auto sm:max-w-4xl" : "sm:max-w-2xl")}>
                    {onEditor ? (
                        <EditorForm
                            key={editorKey}
                            mode={mode}
                            start={start}
                            presetName={preset?.name}
                            keys={keys}
                            viewerPermissions={viewerPermissions}
                            viewerIsPlatformAdmin={viewerIsPlatformAdmin}
                            onBack={mode.kind === "create" && !preset ? () => setStart(null) : undefined}
                            onClose={() => onOpenChange(false)}
                            onSavingChange={setSaving}
                            onDone={(result) => {
                                onSaved?.();
                                if (result && onCreated) onCreated(result);
                                else if (result) setCreated(result);
                            }}
                        />
                    ) : (
                        <ApiKeyStart keys={keys} viewerPermissions={viewerPermissions} onPick={setStart} />
                    )}
                </DialogContent>
            </Dialog>
            {created && <ApiKeyCreatedDialog created={created} onClose={() => setCreated(null)} />}
        </>
    );
}

interface EditorFormProps {
    mode: ApiKeyFormMode;
    start: ApiKeyStartChoice | null;
    presetName?: string;
    keys: ApiKeyRow[];
    viewerPermissions: readonly string[];
    viewerIsPlatformAdmin: boolean;
    onBack?: () => void;
    onClose: () => void;
    onSavingChange: (saving: boolean) => void;
    /** A new key with its secret, or null after an edit. */
    onDone: (created: CreatedKey | null) => void;
}

/** What the editor starts with: the key itself, a task, a copy or nothing. */
function initialOf(mode: ApiKeyFormMode, start: ApiKeyStartChoice | null, taken: string[], viewer: ReadonlySet<string>, presetName?: string, t = english) {
    if (mode.kind === "edit") {
        const { key } = mode;
        return { name: key.name, permissions: key.permissions, choice: (key.expiresAt ? "date" : "never") as ExpiryChoice, date: key.expiresAt ? new Date(key.expiresAt) : null };
    }
    const fresh = { choice: "90d" as ExpiryChoice, date: null };
    if (start?.kind === "template") return { name: freeGroupName(presetName ?? start.template.keyName, taken), permissions: start.template.permissions, ...fresh };
    if (start?.kind === "copy") return { name: freeGroupName(t("common.copyApiKeyFormDialog", { name: start.key.name }), taken), permissions: start.key.effective.filter((permission) => viewer.has(permission)), ...fresh };
    return { name: "", permissions: [] as string[], ...fresh };
}

/** The second step: the name, when the key runs out and its permissions. */
function EditorForm({ mode, start, presetName, keys, viewerPermissions, viewerIsPlatformAdmin, onBack, onClose, onSavingChange, onDone }: EditorFormProps) {
    const t = useTranslations();
    const key = mode.kind === "edit" ? mode.key : null;
    // A key of someone else acts as its owner, so anyone but its owner and a platform admin only
    // renames it or lets it run out sooner, like `updateApiKey`.
    const restricted = key !== null && !mayChangeKey(key, viewerIsPlatformAdmin);
    const { formatDate } = useDateFormatter();
    const viewer = useMemo(() => new Set(viewerPermissions), [viewerPermissions]);
    const taken = useMemo(() => keys.filter((entry) => entry.id !== key?.id).map((entry) => entry.name), [keys, key]);
    const [initial] = useState(() => initialOf(mode, start, taken, viewer, presetName, t));
    const [name, setName] = useState(initial.name);
    // A key in a tenant that shares databases may share them too, for a hosting panel, and a key of
    // the home tenant may manage the tenants and the accounts, for the automation of an MSP, see `keyAreas`.
    const { activeTenantId, tenants, tenantCount } = useTenantView();
    const tenantShares = keyOffersSharing(
        tenants.some((tenant) => tenant.id === activeTenantId && tenant.sharesWithCustomers),
        tenantCount ?? tenants.length,
        initial.permissions,
    );
    const homeTenant = activeTenantId === HOME_TENANT_ID;
    // A key never gets more than the group of its owner may do, and nobody hands out more than they may do.
    const owner = key?.owner;
    const ownerAllows = useMemo(() => (key ? new Set(key.ownerPermissions) : viewer), [key, viewer]);
    const [startHeld] = useState<Set<string>>(() => new Set(knownKeyPermissions(initial.permissions, tenantShares, homeTenant)));
    const [held, setHeld] = useState<Set<string>>(startHeld);
    // The tenants and the accounts show only where the owner holds one of them, or the key does already.
    const areas = useMemo(
        () => keyAreas(tenantShares, homeTenant).filter((area) => !OWNER_ONLY_AREAS.has(area.id) || area.permissions.some((permission) => ownerAllows.has(permission.id) || startHeld.has(permission.id))),
        [tenantShares, homeTenant, ownerAllows, startHeld]
    );
    const [expiry, setExpiry] = useState<{ choice: ExpiryChoice; date: Date | null }>({ choice: initial.choice, date: initial.date });
    const [problem, setProblem] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const lockedReason = (permission: string) => {
        if (!ownerAllows.has(permission)) return key && !key.isMine ? t("apikeys.theGroupOfMayNotSo", { name: owner?.name }) : t("apikeys.yourGroupMayNotSoNo");
        if (!viewer.has(permission)) return t("apikeys.yourGroupMayNotSoYou");
        return null;
    };

    const before = startHeld;
    const changes = useMemo(() => areaChanges(before, held, areas), [before, held, areas]);
    const renamed = key !== null && name.trim() !== key.name;
    const expiresAt = expiryOf(expiry.choice, expiry.date);
    // An untouched date is the stored one, a span counts from now and always changes it.
    const expiryChanged = key !== null && (expiresAt?.getTime() ?? null) !== (key.expiresAt ? Date.parse(key.expiresAt) : null);
    const unchanged = key !== null && !renamed && changes.length === 0 && !expiryChanged;
    const tone = key ? "edit" : "create";

    const runsOut = expiresAt ? t("apikeys.runsOutApiKeyFormDialog", { formatDate: formatDate(expiresAt, "P") }) : t("apikeys.neverRunsOut");
    const summary = key
        ? unchanged
            ? t("common.noChangesYet")
            : [t("common.changed"), [...(renamed ? [t("common.theName")] : []), ...(expiryChanged ? [t("apikeys.whenItRunsOut")] : []), ...changes.map((change) => describeChange(change, before, held))].join(", ")].join(" ")
        : t("apikeys.ofPermissions", { size: held.size, PERMISSIONS: TOTAL_PERMISSIONS, runsOut });

    const busy = (next: boolean) => {
        setSaving(next);
        onSavingChange(next);
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return setProblem(t("common.giveTheKeyAName"));
        // Runs name the key they came from by its name, so two keys never share one.
        if (taken.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) return setProblem(t("apikeys.aKeyByThisNameExists"));
        if (held.size === 0) return setProblem(t("apikeys.giveTheKeyAtLeastOne"));
        if (unchanged) return onClose();

        busy(true);
        try {
            const fields = { name: trimmed, permissions: [...held], expiresAt: expiresAt?.toISOString() ?? null };
            if (key) {
                const result = await updateApiKey(key.id, fields);
                if (!result.success) {
                    toast.error(result.error || t("common.theKeyCouldNotBeSaved"));
                    busy(false);
                    return;
                }
                toast.success(t("common.saved", { trimmed }));
                busy(false);
                onDone(null);
                onClose();
                return;
            }
            const result = await createApiKey({ ...fields, ...(start?.kind === "template" ? { template: start.template.id } : {}) });
            if (!result.success || !result.data) {
                toast.error(result.error || t("common.theKeyCouldNotBeCreated"));
                busy(false);
                return;
            }
            busy(false);
            onDone({ name: trimmed, rawKey: result.data.rawKey, templateId: start?.kind === "template" ? start.template.id : null, permissions: fields.permissions });
            onClose();
        } catch (error) {
            // Without the right to change API keys the actions throw instead of answering.
            log.warn("Saving an API key failed", { apiKeyId: key?.id }, wrapError(error));
            toast.error(t("common.theKeyCouldNotBeSaved"));
            busy(false);
        }
    };

    const note = restricted
        ? t("apikeys.youMayRenameItOrLet")
        : key
        ? t("apikeys.aChangeAppliesToTheNext")
        : start?.kind === "template"
          ? t("apikeys.startsAsItActsAsYou", { label: start.template.label })
          : start?.kind === "copy"
            ? t("apikeys.startsAsACopyOfIt", { name: start.key.name })
            : t("apikeys.startsWithNoPermissionItActs");

    const ownerNote = restricted
        ? t("apikeys.theKeyActsAsSoOnly", { name: owner?.name })
        : key && !key.isMine
        ? t("apikeys.theKeyActsAsTheGroup", { name: owner?.name, value: owner?.groupName ?? t("apikeys.ofTheOwner") })
        : t("apikeys.theKeyActsAsYouIt");

    return (
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogHead
                tone={tone}
                icon={key ? Pencil : Plus}
                action={onBack && (
                    <DialogBackButton onClick={onBack} disabled={saving}>
                        {t("apikeys.changeTask")}
                    </DialogBackButton>
                )}
            >
                <DialogTitle className="truncate text-base">{key ? t("common.editConnectionForm", { noun: key.name }) : t("common.newAPIKey")}</DialogTitle>
                <DialogDescription className={dialogNoteClass(tone)}>{note}</DialogDescription>
            </DialogHead>

            {/* A phone gives the editor all the height the head and the foot leave. From sm up it keeps one
                height, so switching areas does not make the dialog jump. */}
            <div className="flex min-h-0 flex-1 flex-col sm:h-[min(40rem,calc(95dvh-9.5rem))] sm:flex-none">
                <PermissionEditor
                    fields={
                        <>
                            <NameField
                                value={name}
                                onChange={(next) => {
                                    setName(next);
                                    setProblem(null);
                                }}
                                error={problem}
                                placeholder={t("apikeys.likeDeployPipeline")}
                            />
                            <ExpiryField
                                choice={expiry.choice}
                                date={expiry.date}
                                onChange={(choice, date) => setExpiry({ choice, date })}
                                latest={restricted && key?.expiresAt ? new Date(key.expiresAt) : undefined}
                            />
                        </>
                    }
                    held={held}
                    onHeldChange={(next) => {
                        setHeld(next);
                        setProblem(null);
                    }}
                    lockedReason={lockedReason}
                    readOnly={restricted ? t("apikeys.onlyItsOwnerOrAPlatformApiKeyFormDialog") : undefined}
                    withNeeds={false}
                    areas={areas}
                    changedAreas={key ? new Set(changes.map((change) => change.area.id)) : undefined}
                    note={
                        <div className="flex gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs">
                            <UserRound className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span>{ownerNote}</span>
                        </div>
                    }
                />
            </div>

            {/* On a phone the summary takes a line of its own above the buttons. */}
            <div className={cn(DIALOG_FOOTER, "flex flex-col gap-2 sm:flex-row sm:items-center")}>
                <span className="min-w-0 truncate text-xs text-muted-foreground sm:mr-auto" title={summary}>
                    {!key && onBack ? t("common.step2Of2", { summary }) : summary}
                </span>
                <div className="flex shrink-0 items-center justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={saving || unchanged}>
                        {saving && <Loader2 className="animate-spin" />}
                        {key ? t("jobs.save") : t("common.createKey")}
                    </Button>
                </div>
            </div>
        </form>
    );
}
