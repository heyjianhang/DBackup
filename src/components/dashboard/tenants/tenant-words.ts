import { english, localized } from "@/i18n/translate";
import type { TenantMembersData } from "@/app/actions/tenant/members";
import { ALLOWANCE_KINDS, ALLOWANCE_NOUNS, limitsAnything, type AllowanceKind, type TenantAllowances } from "@/lib/tenant/allowances";
import type { TenantRemoval, TenantRow } from "@/services/tenant/tenant-service";
import type { TenantHealth, TenantSummary } from "@/services/tenant/tenant-summaries";

/**
 * The words and rules of the Tenants page as plain functions: what a delete loses, why a tenant
 * cannot be deleted, which accounts Add member offers, what the numbers above the list say, what
 * other tenants share with a tenant and what it may not add itself.
 */

/** A tenant as the Tenants page lists it: what it holds, its databases and how its backups went. */
export interface TenantListRow extends TenantRow {
    databases: number;
    health: TenantHealth;
}

/** The rows of the page, each with the databases and the health of its summary, none for a tenant without one. */
export function withSummaries(rows: readonly TenantRow[], summaries: readonly TenantSummary[]): TenantListRow[] {
    const byId = new Map(summaries.map((summary) => [summary.id, summary]));
    return rows.map((row) => ({ ...row, databases: byId.get(row.id)?.databases ?? 0, health: byId.get(row.id)?.health ?? null }));
}

/** "1 connection", "3 jobs". */
export function countOf(count: number, noun: string, plural = `${noun}s`, t = english): string {
    return t.count(count, noun, plural);
}

/** The tenants whose newest backup of a job failed, and the ones where one missed a copy. */
export function troubledTenants(rows: readonly Pick<TenantListRow, "name" | "health">[]): { failed: string[]; partial: string[] } {
    return {
        failed: rows.filter((row) => row.health === "failed").map((row) => row.name),
        partial: rows.filter((row) => row.health === "partial").map((row) => row.name),
    };
}

/** "a", "a and b", "a, b and c". */
export function listText(items: string[], t = english): string {
    if (items.length <= 1) return items[0] ?? "";
    return t("common.andConnectionDeleteDialog", { value: items.slice(0, -1).join(", "), value2: items[items.length - 1] });
}

/**
 * Whether the viewer looks after a tenant on the Tenants page: they may manage the tenants and,
 * unless `managedIds` is null for every tenant, their platform group reaches it. A membership opens
 * a tenant but gives no right on the platform, so Edit and Delete would only be refused there.
 */
export function managesTenant(row: Pick<TenantRow, "id">, canManage: boolean, managedIds: readonly string[] | null): boolean {
    return canManage && (managedIds === null || managedIds.includes(row.id));
}

/** Why a tenant stays, or null when a platform admin may delete it. */
export function deleteRefusal(row: Pick<TenantRow, "id" | "isHome">, activeTenantId: string | null, t = english): string | null {
    if (row.isHome) return t("tenants.theHomeTenantHoldsWhatThe");
    if (row.id === activeTenantId) return t("tenants.youWorkInThisTenantOpen");
    return null;
}

/** One line of what a delete takes with it, for the list of its dialog. */
export interface TenantLoss {
    name: string;
    detail: string;
}

/** What deleting a tenant loses, from the numbers of its row before it runs. */
export function deletionLoss(row: Pick<TenantRow, "connections" | "jobs" | "members">, t = english): TenantLoss[] {
    return [
        { name: countOf(row.connections, "connection", undefined, t), detail: t("tenants.withTheirHealthHistory") },
        { name: countOf(row.jobs, "job", undefined, t), detail: t("tenants.withTheirRunsAndLogs") },
        { name: t("common.encryptionKeysAndSavedLogins"), detail: t("tenants.itsBackupsNeedTheseKeys") },
        { name: t("tenants.templatesAPIKeysAndTheAudit"), detail: t("tenants.everythingElseItHolds") },
        { name: countOf(row.members, "membership", undefined, t), detail: t("tenants.theAccountsStay") },
    ];
}

/** The toast after a delete, from what the server says it took. */
export function removalText(removal: TenantRemoval, t = english): string {
    const parts = [
        countOf(removal.connections, "connection", undefined, t),
        countOf(removal.jobs, "job", undefined, t),
        countOf(removal.runs, "run", undefined, t),
        countOf(removal.keys, "encryption key", undefined, t),
    ];
    return t("tenants.isDeletedWith", { name: removal.name, listText: listText(parts, t) });
}

/** The accounts Add member offers: every account that is no member of the tenant yet, by name. */
export function addableAccounts(data: Pick<TenantMembersData, "accounts" | "members">): TenantMembersData["accounts"] {
    const members = new Set(data.members.map((member) => member.id));
    return data.accounts.filter((account) => !members.has(account.id));
}

/** The destinations and channels shared with a tenant, or by it. */
type SharedCounts = TenantRow["provided"];

/** "2 destinations" and "1 channel", leaving out a kind with none. */
export function sharedParts(counts: SharedCounts, t = english): string[] {
    return [
        counts.destinations > 0 ? countOf(counts.destinations, "destination", undefined, t) : null,
        counts.channels > 0 ? countOf(counts.channels, "channel", undefined, t) : null,
    ].filter((part): part is string => part !== null);
}

/** What other tenants share with a tenant in a sentence, for the dialog of what it may add. */
export function providedSentence(provided: SharedCounts, t = english): string {
    const parts = sharedParts(provided, t);
    return parts.length > 0 ? t("tenants.ofOtherTenants", { listText: listText(parts, t) }) : t("common.nothingYet");
}

/** The short word of each kind in a tag, like "No own destinations, channels". */
const localizedShortNouns = localized<Record<AllowanceKind, string>>((t) => ({
    databases: "databases",
    directorySources: t("tenants.directorySources"),
    destinations: "destinations",
    channels: "channels",
    apiKeys: t("common.apiKeys"),
}));

/**
 * What a tenant may not add itself, as the tag of its row and the sentence on hover, or null when
 * it adds everything. The home tenant always does.
 */
export function heldBack(row: Pick<TenantRow, "isHome" | "allowances">, t = english): { tag: string; sentence: string } | null {
    if (row.isHome || !limitsAnything(row.allowances)) return null;
    const off = ALLOWANCE_KINDS.filter((kind) => !row.allowances[kind]);
    const nouns = off.map((kind) => ALLOWANCE_NOUNS[kind]);
    const last = nouns.pop();
    return {
        tag: off.length === ALLOWANCE_KINDS.length ? t("tenants.addsNothing") : t("tenants.noOwnResources", { kinds: off.map((kind) => localizedShortNouns(t)[kind]).join(t.locale === "zh-CN" ? "、" : ", ") }),
        sentence: t("tenants.addsNoOfItsOwn", { detail: nouns.length > 0 ? t("tenants.or", { value: nouns.join(", "), last }) : last }),
    };
}

/** The kinds whose switch differs from what the tenant has, with their new value, which is all Save sends. */
export function allowancesPatch(before: TenantAllowances, after: TenantAllowances): Partial<TenantAllowances> {
    return Object.fromEntries(ALLOWANCE_KINDS.filter((kind) => before[kind] !== after[kind]).map((kind) => [kind, after[kind]]));
}

/** Whether two settings of the network say the same, the ranges in any order. */
export function sameNetwork(a: TenantRow["network"], b: TenantRow["network"]): boolean {
    return a.blocks === b.blocks && a.allowed.length === b.allowed.length && a.allowed.every((range) => b.allowed.includes(range));
}

/**
 * What a tenant reaches of the local network, for its row: a tag while it reaches it, which is
 * worth a look, and the words of a block with the ranges it reaches anyway. The home tenant is the
 * platform and reaches what the server reaches.
 */
export function networkNote(row: Pick<TenantRow, "isHome" | "network">, t = english): { text: string; detail: string | null; reaches: boolean } {
    if (row.isHome) return { text: t("common.platform"), detail: null, reaches: false };
    if (!row.network.blocks) return { text: t("tenants.reachesIt"), detail: null, reaches: true };
    const count = row.network.allowed.length;
    return { text: t("tenants.blocked"), detail: count > 0 ? t("tenants.allowed", { countOf: countOf(count, "range", undefined, t) }) : null, reaches: false };
}

/** "3 a day" or "Off", what a customer may start of every database given to it. */
export function onDemandWords(perDay: number | null, t = english): string {
    return perDay === null ? t("common.off") : t("common.aDay", { perDay });
}

