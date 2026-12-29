import { countNoun, describeBulkFailures, summarizeBulkResult, type BulkLabels, type BulkResult } from "@/lib/core/bulk";
import type { Translate } from "@/i18n/translate";

/** Keep the API's English result format and format just the messages shown in the table. */
export function bulkCount(count: number, labels: BulkLabels, t: Translate) {
    if (t.locale === "en") return countNoun(count, labels);
    const unit = t.unit(count, labels.noun);
    // Some actions supply a localized template name instead of a standard noun.
    return t("bulk.count", { count, unit: unit === labels.noun ? t("bulk.namedItem", { noun: unit }) : unit });
}

export function bulkSummary(result: BulkResult, labels: BulkLabels, t: Translate) {
    if (t.locale === "en") return summarizeBulkResult(result, labels);
    const done = result.succeeded.length;
    const failed = result.failed.length;
    const count = bulkCount(done + failed, labels, t);
    const verb = t.schema(labels.verbPast);
    if (!done && !failed) return t("bulk.noChange");
    if (!done) return t("bulk.failed", { count, verb });
    if (!failed) return t("bulk.done", { count, verb });
    return t("bulk.partial", { count, verb, done, failed });
}

export function bulkFailures(result: BulkResult, labels: BulkLabels, t: Translate) {
    if (t.locale === "en") return describeBulkFailures(result, labels);
    return {
        title: t("bulk.failed", { count: bulkCount(result.failed.length, labels, t), verb: t.schema(labels.verbPast) }),
        note: t("bulk.totals", { done: result.succeeded.length, total: result.succeeded.length + result.failed.length }),
    };
}
