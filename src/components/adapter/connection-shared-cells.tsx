"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { connectionVersion } from "@/lib/adapters/connection-summary";
import { cn } from "@/lib/utils";
import type { ListedDatabases } from "@/services/adapters/connection-databases";
import type { SharedServerTerms } from "@/services/sharing/shared-server-rows";
import { Muted } from "./connection-cells";
import type { AdapterConfig } from "./types";

/**
 * The cells of a server of another tenant in the list of databases, one row per server like an own
 * connection, with the databases of it the tenant got. Its provider runs the server and backs them
 * up, so the row tells whose job does that and how their backups went.
 */

/** "2 databases yours", or "1 database yours". */
export function databasesYours(count: number, t = english): string {
    return t("adapter.yours", { count: count.toLocaleString(), value: t.unit(count, "database", "databases") });
}

/** "acme_shop, acme_crm", and from three on "acme_shop, acme_crm and 10 more". */
export function databaseNames(names: readonly string[], total = names.length, t = english): string {
    const shown = names.slice(0, 2).join(", ");
    return total > 2 ? t("common.andMore", { shown, value: (total - 2).toLocaleString() }) : shown;
}

/** How the tenant got them: by name, or by the patterns of the provider's rules, which give a new one too. */
export function givenText(terms: Pick<SharedServerTerms, "rules">, t = english): string {
    if (terms.rules.length === 0) return t("adapter.givenToYou");
    return t("adapter.everyDatabase", { value: terms.rules.map((rule) => rule.pattern).join(t("adapter.or")) });
}

/** "MySQL 8.0 · 2 databases yours", the line under the name of a provided server. */
export function sharedKindLine(config: Pick<AdapterConfig, "metadata">, terms: Pick<SharedServerTerms, "databases">, kind: string, t = english): string {
    const version = connectionVersion(config.metadata);
    return `${kind}${version ? ` ${version}` : ""} · ${databasesYours(terms.databases.length, t)}`;
}

/** "every day at 02:00", the schedule of the provider's job in words that go inside a sentence. */
export function scheduleText(schedule: string | null, t = english): string | null {
    if (!schedule) return null;
    const words = describeSchedule(schedule, t);
    return words.described ? words.text.charAt(0).toLowerCase() + words.text.slice(1) : t("adapter.onTheSchedule", { text: words.text });
}

function TwoLines({ first, second }: { first: string; second: string }) {
    return (
        <span className="block min-w-0 max-w-64">
            <span className="block truncate text-sm" title={first}>{first}</span>
            <span className="block truncate text-xs text-muted-foreground" title={second}>{second}</span>
        </span>
    );
}

/** The databases of a provided server the tenant got, and how it got them. */
export function SharedDatabasesCell({ terms }: { terms: SharedServerTerms }) {
    const t = useTranslations();
    const names = terms.databases.map(({ database }) => database.databaseName);
    return <TwoLines first={databaseNames(names, undefined, t)} second={givenText(terms, t)} />;
}

/** How many databases an own server held at its last read, and the first of them. Empty before the first read. */
export function ListedDatabasesCell({ listed }: { listed: ListedDatabases | null | undefined }) {
    const t = useTranslations();
    if (!listed) return <Muted>-</Muted>;
    if (listed.count === 0) return <Muted>{t("common.none")}</Muted>;
    return <TwoLines first={`${listed.count.toLocaleString()} ${t.unit(listed.count, "database", "databases")}`} second={databaseNames(listed.names, listed.count, t)} />;
}

/** Who backs them up, the provider with the schedule of its job. */
export function SharedBackedUpByCell({ terms }: { terms: SharedServerTerms }) {
    const t = useTranslations();
    const schedule = scheduleText(terms.schedule, t);
    return <TwoLines first={terms.providerName} second={schedule ? t("adapter.theirJob", { schedule }) : t("adapter.noScheduleOfTheirs")} />;
}

/** The newest backup of its databases and how many the tenant has, like the size and count of a destination. */
export function SharedLastBackupCell({ terms }: { terms: Pick<SharedServerTerms, "lastBackup" | "backups"> }) {
    const t = useTranslations();
    const last = terms.lastBackup;
    if (!last) return <Muted>{t("common.noneYet")}</Muted>;
    return (
        <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
            <span className={cn("size-1.5 shrink-0 rounded-full", last.passed === false ? "bg-destructive" : "bg-success")} aria-hidden="true" />
            <RelativeTime date={last.at} />
            {last.passed === false && <span className="sr-only">{t("adapter.itsCheckFailed")}</span>}
            <span className="text-xs text-muted-foreground tabular-nums">
                {t.count(terms.backups, "backup")}
            </span>
        </span>
    );
}
