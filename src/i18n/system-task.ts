import type { SystemTaskId } from "@/services/system/system-task-definitions";
import type { Translate } from "./translate";

/** Match only the summaries DBackup records for this task. Leave diagnostics and destination names intact. */
export function taskSummary(id: SystemTaskId, summary: string, t: Translate): string {
    if (t.locale === "en") return summary;
    let match: RegExpExecArray | null;
    switch (id) {
        case "system.update_db_versions":
            if (summary === "No sources to read") return t.schema(summary);
            match = /^(\d+) of ([\d,]+) sources? answered$/.exec(summary);
            if (match) return t("settings.summarySourcesAnswered", { answered: match[1], total: match[2] });
            break;
        case "system.refresh_storage_stats":
        case "system.warmup_storage_cache":
            match = /^([\d,]+) destinations?$/.exec(summary);
            if (match) return t("settings.summaryDestinations", { count: match[1] });
            match = /^(\d+) of ([\d,]+) destinations? failed$/.exec(summary);
            if (match) return t("settings.summaryDestinationsFailed", { failed: match[1], total: match[2] });
            break;
        case "system.check_for_updates":
            if (summary === "Look for new versions is off") return t.schema(summary);
            match = /^(v[\w.+-]+) is (current|out)$/.exec(summary);
            if (match) return match[2] === "current"
                ? t("settings.summaryCurrent", { version: match[1] })
                : t("settings.summaryNew", { version: match[1] });
            break;
        case "system.sync_permissions":
            if (summary === "No group with every permission") return t.schema(summary);
            match = /^(\d+) permissions$/.exec(summary);
            if (match) return t("settings.summaryPermissions", { count: match[1] });
            break;
        case "system.stuck_execution_check":
            if (summary === "Nothing stuck" || summary === "Nothing running") return t.schema(summary);
            match = /^([\d,]+) stuck runs? failed$/.exec(summary);
            if (match) return t("settings.summaryStuck", { count: match[1] });
            break;
        case "system.clean_audit_logs":
            if (summary === "Nothing to remove") return t.schema(summary);
            match = /^([\d,]+) removed$/.exec(summary);
            if (match) return t("settings.summaryRemoved", { count: match[1] });
            break;
        case "system.config_backup":
            if (summary === "Off under Configuration backup") return t.schema(summary);
            if (summary.startsWith("To ")) return t("settings.summaryDestination", { name: summary.slice(3) });
            break;
        case "system.integrity_check":
            if (summary === "The other tenants could not be read") return t.schema(summary);
            match = /^([\d,]+) backups? passed$/.exec(summary);
            if (match) return t("settings.summaryPassed", { count: match[1] });
            match = /^(\d+) of ([\d,]+) failed$/.exec(summary);
            if (match) return t("settings.summaryFailed", { failed: match[1], total: match[2] });
            match = /^Failed in ([\d,]+) tenants?$/.exec(summary);
            if (match) return t("settings.summaryTenants", { count: match[1] });
            match = /^([\d,]+) destinations? unreachable$/.exec(summary);
            if (match) return t("settings.summaryUnreachable", { count: match[1] });
            break;
        case "system.optimize_database":
            if (summary === "Nothing unused" || summary === "The database stayed busy for an hour") return t.schema(summary);
            match = /^Only ([\d,.]+ [KMGTPE]?B) unused$/.exec(summary);
            if (match) return t("settings.summaryUnused", { size: match[1] });
            match = /^([\d,.]+ [KMGTPE]?B) freed$/.exec(summary);
            if (match) return t("settings.summaryFreed", { size: match[1] });
            match = /^([\d,]+) runs? kept going for an hour$/.exec(summary);
            if (match) return t("settings.summaryBusy", { count: match[1] });
            break;
    }
    return summary;
}
