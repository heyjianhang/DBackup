"use client";

import { permissionLine } from "@/i18n/access";
import { useTranslations } from "@/i18n/client";
import { useState } from "react";
import { Building2, Loader2, Plus, TriangleAlert, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { setTenantMember } from "@/app/actions/tenant/members";
import { Section } from "@/components/adapter/connection-details-sections";
import { TenantTileMark } from "@/components/tenant/tenant-pick";
import { useTenantName, useTenantView } from "@/components/tenant/tenant-view";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { summarizeAccess } from "@/lib/auth/access-summary";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { HOME_TENANT_ID } from "@/lib/tenant/home";
import type { UserRow, UsersGroup } from "@/services/user/users-types";
import { givableIn, type TenantReach } from "./user-access";
import { GroupPicker } from "./user-group-picker";
import { TenantField, tenantGroupsMeta } from "./user-tenant-field";
import { namedTenants, onPlatform, type NamedTenantRole } from "./user-tenants";

const log = logger.child({ component: "user-tenants-section" });

interface UserTenantsSectionProps {
    /** A row of All tenants, which names every tenant of the account. */
    user: UserRow;
    groups: UsersGroup[];
    /** Whoever may manage the tenants gives and takes the group of each tenant they look after. */
    canManage: boolean;
    /** The tenants whose members the viewer looks after, those their platform group reaches. Null for every tenant. */
    managedTenants?: readonly string[] | null;
    /** The groups the viewer may give, each in its tenant. Null for every group. */
    givableGroups?: readonly string[] | null;
    onChanged: () => void;
}

/**
 * The tenants of an account on the list of every account, in place of the access of one group:
 * each tenant with the group there, picked from the groups of that tenant, Remove from the tenant,
 * and Add to a tenant with one of its groups. Each change is one membership, written into the log
 * of that tenant. A platform admin changes every tenant, so a tenant may be left without anyone
 * else who manages its members, or without members at all. Someone of a platform group changes only
 * the tenants it reaches, with the groups that may do no more than they may there, like the server.
 */
export function UserTenantsSection({ user, groups, canManage, managedTenants = null, givableGroups = null, onChanged }: UserTenantsSectionProps) {
    const t = useTranslations();
    const nameOf = useTenantName();
    const { tenants } = useTenantView();
    const roles = namedTenants(user.tenants ?? [], nameOf);
    const [busy, setBusy] = useState<string | null>(null);
    const [removing, setRemoving] = useState<NamedTenantRole | null>(null);
    const [adding, setAdding] = useState(false);
    const [newTenant, setNewTenant] = useState("");
    const [newGroup, setNewGroup] = useState("");

    const reach: TenantReach = { managedTenants, givableGroups };
    // A tenant to add to is one the viewer looks after and may give a group in.
    const open = canManage ? tenants.filter((tenant) => !roles.some((role) => role.tenantId === tenant.id) && givableIn(groups, tenant.id, reach).length > 0) : [];
    // A group the viewer may not give they may not take either, so its row stays as it is.
    const changeable = (role: NamedTenantRole) => canManage && givableIn(groups, role.tenantId, reach).some((group) => group.id === role.group.id);

    /** Gives the group in a tenant, or takes the account out of it with null. True when it went through. */
    const save = async (tenantId: string, groupId: string | null, done: string): Promise<boolean> => {
        setBusy(tenantId);
        try {
            const result = await setTenantMember(tenantId, user.id, groupId);
            if (!result.success) {
                toast.error(result.error);
                return false;
            }
            toast.success(done);
            onChanged();
            return true;
        } catch (error: unknown) {
            // Anyone but a platform admin is refused with a throw.
            log.warn("Changing a tenant of a user failed", { userId: user.id, tenantId }, wrapError(error));
            toast.error(t("users.theTenantCouldNotBeChanged"));
            return false;
        } finally {
            setBusy(null);
        }
    };

    const add = async () => {
        const tenantName = nameOf(newTenant) ?? t("common.theTenant");
        if (await save(newTenant, newGroup, t("common.worksInNow", { nameOf: user.name, name: tenantName }))) {
            setAdding(false);
            setNewTenant("");
            setNewGroup("");
        }
    };

    const aside = canManage && open.length > 0 && !adding ? (
        <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-sm font-medium text-foreground outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50"
        >
            <Plus className="size-3.5" aria-hidden="true" />
            {t("users.addToATenant")}
        </button>
    ) : roles.length > 0 ? `${roles.length} ${t.unit(roles.length, "tenant", "tenants")}` : undefined;

    return (
        <Section title={t("common.tenants")} aside={aside}>
            {roles.length === 0 && onPlatform(user) && (
                <p className="text-sm text-muted-foreground">{t("users.worksInNoTenantOfIts")}</p>
            )}
            {roles.length === 0 && !onPlatform(user) && (
                <div className="relative flex gap-3 overflow-hidden rounded-lg border border-warning/30 bg-warning/5 p-3 pl-4">
                    <span className="absolute inset-y-0 left-0 w-1 bg-warning" aria-hidden="true" />
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    <div className="min-w-0 space-y-1 text-sm">
                        <p className="font-medium">{t("users.inNoTenant")}</p>
                        <p className="text-muted-foreground">{t("users.signsInButSeesAndDoesUserTenantsSection")}</p>
                    </div>
                </div>
            )}

            {roles.length > 0 && (
                <ul className="divide-y border-y">
                    {roles.map((role) => {
                        const group = groups.find((entry) => entry.id === role.group.id);
                        // Only the groups the viewer may give there, which the server checks the same.
                        const offered = givableIn(groups, role.tenantId, reach);
                        return (
                            <li key={role.tenantId} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                                <TenantTileMark name={role.tenantName} className="size-8 rounded-lg" />
                                <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
                                        <span className="truncate">{role.tenantName}</span>
                                        {role.tenantId === HOME_TENANT_ID && <span className="shrink-0 text-xs font-normal text-muted-foreground">{t("common.home")}</span>}
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                        {group ? permissionLine(summarizeAccess(group.permissions, group.superAdmin), t) : role.group.name}
                                    </div>
                                </div>
                                {changeable(role) ? (
                                    <div className="flex w-full min-w-0 items-center gap-2 sm:w-56">
                                        <div className="min-w-0 flex-1">
                                            <GroupPicker
                                                groups={offered}
                                                // The groups are those the viewer may give in that tenant already, see `givableIn`.
                                                viewerPlatformAdmin
                                                allowNone={false}
                                                value={role.group.id}
                                                disabled={busy !== null}
                                                aria-label={t("users.groupIn", { tenantName: role.tenantName })}
                                                onChange={(groupId) => {
                                                    if (groupId === role.group.id) return;
                                                    const name = groups.find((entry) => entry.id === groupId)?.name ?? t("common.theGroup");
                                                    void save(role.tenantId, groupId, t("users.isInInNow", { name: user.name, name2: name, tenantName: role.tenantName }));
                                                }}
                                            />
                                        </div>
                                        <Button
                                            variant="ghost-destructive"
                                            size="icon-sm"
                                            className="shrink-0"
                                            disabled={busy !== null}
                                            onClick={() => setRemoving(role)}
                                            aria-label={t("common.removeFrom", { tenantName: role.tenantName })}
                                        >
                                            {busy === role.tenantId ? <Loader2 className="animate-spin" /> : <UserMinus />}
                                        </Button>
                                    </div>
                                ) : (
                                    <span className="shrink-0 text-sm">{role.group.name}</span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {adding && (
                <div className="space-y-2 rounded-lg border p-3">
                    <p className="flex items-center gap-2 text-sm font-medium">
                        <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
                        {t("users.addToATenant")}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <TenantField
                            tenants={open}
                            metaOf={tenantGroupsMeta(groups, t)}
                            value={newTenant}
                            onChange={(tenantId) => {
                                // A group belongs to its tenant, so a pick of another tenant starts the group anew.
                                if (tenantId !== newTenant) setNewGroup("");
                                setNewTenant(tenantId);
                            }}
                            aria-label={t("users.theTenant")}
                        />
                        <GroupPicker
                            groups={newTenant ? givableIn(groups, newTenant, reach) : []}
                            // The groups are those the viewer may give in that tenant already, see `givableIn`.
                            viewerPlatformAdmin
                            allowNone={false}
                            value={newGroup}
                            onChange={setNewGroup}
                            disabled={!newTenant}
                            aria-label={t("users.theGroupInTheTenant")}
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setAdding(false)}>{t("common.cancel")}</Button>
                        <Button tone="create" size="sm" disabled={!newTenant || !newGroup || busy !== null} onClick={() => void add()}>
                            {busy === newTenant && <Loader2 className="animate-spin" />}
                            {t("common.add")}
                        </Button>
                    </div>
                </div>
            )}

            {removing && (
                <ConfirmDialog
                    open
                    onOpenChange={(next) => !next && setRemoving(null)}
                    title={t("common.removeFromTenantMemberRow", { name: user.name, tenantName: removing.tenantName })}
                    note={t("users.theyLoseWhatTheGroupGave")}
                    icon={UserMinus}
                    description={t("users.noLongerSeesTheirAccountAnd", { name: user.name, tenantName: removing.tenantName })}
                    confirmLabel={t("common.removeFrom", { tenantName: removing.tenantName })}
                    destructive
                    isPending={busy === removing.tenantId}
                    onConfirm={async () => {
                        if (await save(removing.tenantId, null, t("users.noLongerWorksIn", { name: user.name, tenantName: removing.tenantName }))) setRemoving(null);
                    }}
                />
            )}
        </Section>
    );
}
