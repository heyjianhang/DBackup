import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { localizedPasswordProblem, policyDescription } from "@/i18n/password";
import { retentionCount, retentionDuration, retentionSettings } from "@/i18n/retention";
import { taskSummary } from "@/i18n/system-task";
import { searchSettings, settingsIndex } from "@/components/dashboard/settings/settings-index";
import { changesOf } from "@/components/dashboard/settings/settings-values";
import { describePolicy, LEVEL_RULES } from "@/lib/auth/password-policy";
import { DATA_RETENTION_SETTINGS, EXECUTION_HISTORY_KEEP_LATEST, formatRetentionDays } from "@/lib/core/data-retention";
import { DATE_FORMATS, TIME_FORMATS } from "@/lib/core/profile-formats";
import { COLOR_FAMILY_NAMES, colorName, TASK_COLOR_LABELS, TASK_COLOR_WHERE } from "@/lib/core/task-colors";
import { TENANT_EVENT_DEFINITIONS } from "@/lib/notifications/tenant-events";
import { EVENT_DEFINITIONS } from "@/lib/notifications/events";
import { DEFAULT_TASK_CONFIG } from "@/services/system/system-task-definitions";
import { permissionSentences } from "@/i18n/access";
import { summarizeAccess } from "@/lib/auth/access-summary";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { EMPTY_SETUP } from "@/components/dashboard/setup/setup-model";
import { SetupPreview } from "@/components/dashboard/setup/setup-preview";
import { LanguageProvider } from "@/i18n/client";
import { resolveLocale } from "@/i18n/locale";
import { en, zh } from "@/i18n/messages";
import { english, translator, type MessageKey } from "@/i18n/translate";
import { jobParts } from "@/components/dashboard/jobs/job-form-layout";
import { jobDefaults, localizedJobSchema } from "@/components/dashboard/jobs/job-form-schema";
import { buildCron, DEFAULT_SCHEDULE, describeSimple, type SimpleSchedule } from "@/components/dashboard/jobs/schedule-model";
import { starterLabel } from "@/components/dashboard/history/starter-label";
import { runAgainLabel } from "@/components/dashboard/history/run-actions";
import { startedByOptions } from "@/components/dashboard/storage/explorer/backup-filters";
import { restoreSummary } from "@/components/dashboard/storage/restore/restore-confirm";
import { databaseSentence, restoreLabel, type DbRow } from "@/components/dashboard/storage/restore/restore-model";
import { bulkCount, bulkFailures, bulkSummary } from "@/components/ui/bulk-messages";
import { ExecutionStatusBadge } from "@/components/dashboard/widgets/execution-status";
import { runs } from "./storage/explorer-fixtures";

const chinese = translator("zh-CN");

describe("dashboard language", () => {
    it("prefers an explicit choice, then a supported browser language, then English", () => {
        expect(resolveLocale("en", "zh-CN")).toBe("en");
        expect(resolveLocale("zh-CN", "en-US")).toBe("zh-CN");
        expect(resolveLocale("invalid", "de, zh-Hans-CN;q=0.8, en;q=0.4")).toBe("zh-CN");
        expect(resolveLocale(undefined, "zh;q=0.3, en-GB;q=0.9")).toBe("en");
        expect(resolveLocale(undefined, "ja, zh;q=0")).toBe("en");
        expect(resolveLocale()).toBe("en");
    });

    it("keeps both catalogs complete and preserves every data placeholder", () => {
        const keys = Object.keys(en) as MessageKey[];
        expect(Object.keys(zh).sort()).toEqual([...keys].sort());
        // English agreement ("is"/"are", plural "s") carries no additional data in Chinese.
        const data = (message: string) => [...message.matchAll(/\{(\w+)\}/g)]
            .map((match) => match[1]).filter((name) => !/^(?:suffix|inflection)\d*$/.test(name)).sort();
        const broken = keys.filter((key) => !zh[key].trim() || !en[key].trim()
            || data(zh[key]).join(",") !== data(en[key]).join(","));
        expect(broken).toEqual([]);
    });

    it("localizes every retention row and choice without changing its stored value", () => {
        expect(retentionSettings(english)).toEqual(DATA_RETENTION_SETTINGS);
        const rows = retentionSettings(chinese);
        expect(rows.map((row) => row.label)).toEqual(["执行日志", "执行记录", "审计日志", "通知记录", "存储用量记录", "健康检查记录", "已删除项目"]);
        expect(rows.find((row) => row.id === "executionHistory")?.description).toContain(`最近的 ${EXECUTION_HISTORY_KEEP_LATEST} 条`);
        for (const row of rows) {
            expect(row.description).toMatch(/\p{Script=Han}/u);
            for (const count of [0, 1, 2, 1000]) expect(retentionCount(row.id, count, chinese)).not.toMatch(/[a-z]/i);
            for (const days of row.choices) {
                expect(retentionDuration(days, english)).toBe(formatRetentionDays(days));
                expect(retentionDuration(days, chinese)).toMatch(/^(永久保留|\d+ (天|年))$/);
            }
        }
        expect(retentionCount("executionLogs", 1, english)).toBe("1 run with logs");
        expect(retentionCount("executionLogs", 2, english)).toBe("2 runs with logs");
        expect(retentionCount("auditLog", 1, english)).toBe("1 entry");
        expect(retentionCount("auditLog", 1000, chinese)).toBe("1,000 条记录");
        expect(retentionDuration(0, chinese)).toBe("永久保留");
        expect(retentionDuration(730, chinese)).toBe("2 年");
    });

    it("finds a Chinese retention label or phrase inside a sentence and keeps English prefix matching", () => {
        const index = settingsIndex([], [], true, chinese);
        const ids = (term: string) => searchSettings(index, term).hits.map((entry) => entry.id);
        expect(ids("审计日志")).toContain("retention.auditLog");
        expect(ids("增量备份链")).toContain("retention.executionHistory");
        expect(ids("DBackup 通知 原文")).toContain("retention.notificationHistory");
        expect(searchSettings(settingsIndex([]), "backup").hits.map((hit) => hit.id)).not.toContain("general");
        expect(changesOf({ active: false }, { active: true }, { active: { label: "通知" } }, chinese))
            .toEqual([{ label: "通知", from: "关闭", to: "开启" }]);
    });

    it("has translations for every built-in task, linked setting and notification event", () => {
        const tasks = Object.values(DEFAULT_TASK_CONFIG);
        const labels = [
            ...tasks.flatMap(({ label, description, follows }) => [label, description, ...(follows ? [follows.setting] : [])]),
            ...[...EVENT_DEFINITIONS, ...TENANT_EVENT_DEFINITIONS].flatMap(({ name, description }) => [name, description]),
        ];
        expect(labels.filter((label) => !/\p{Script=Han}/u.test(chinese.schema(label)))).toEqual([]);
        expect(taskSummary("system.check_for_updates", "v5.2.0 is current", chinese)).toBe("v5.2.0 已是最新版本");
        expect(taskSummary("system.clean_audit_logs", "1,234 removed", chinese)).toBe("已清理 1,234 条记录");
        expect(taskSummary("system.config_backup", "To Run history", chinese)).toBe("已备份到 Run history");
        expect(taskSummary("system.clean_audit_logs", "read failed: /data/Run logs", chinese)).toBe("read failed: /data/Run logs");
        expect(taskSummary("system.refresh_storage_stats", "1 destination", english)).toBe("1 destination");
    });

    it("translates profile format and color names and keeps custom colors unchanged", () => {
        const labels = [
            ...Object.values(TASK_COLOR_LABELS), ...Object.values(TASK_COLOR_WHERE),
            ...COLOR_FAMILY_NAMES.map(colorName), ...[...DATE_FORMATS, ...TIME_FORMATS].map((format) => format.label),
        ];
        expect(labels.filter((label) => label !== "ISO" && !/\p{Script=Han}/u.test(chinese.schema(label)))).toEqual([]);
        expect(chinese.schema(colorName("#abcdef"))).toBe("#abcdef");
    });

    it("uses the selected password rules in both the policy preview and the form", () => {
        const custom = { ...LEVEL_RULES.strong, special: 3, lower: false };
        expect(policyDescription(custom, english)).toBe(describePolicy(custom));
        expect(policyDescription(custom, chinese)).toContain("3 个特殊字符");
        expect(policyDescription(custom, chinese)).not.toContain("小写字母");
        expect(localizedPasswordProblem("x", custom, {}, chinese)).toBe("新密码至少 16 个字符。");
        expect(localizedPasswordProblem("test1234", LEVEL_RULES.basic, {}, chinese)).toBeNull();
    });

    it("keeps distinct meanings of identical English labels in their own contexts", () => {
        const cases = [
            ["restore.data", "恢复"], ["trash.restore", "还原"],
            ["run.running", "执行中"], ["stats.live", "进行中（含排队）"],
            ["common.everything", "全部保留"], ["common.noRestrictions", "无限制"], ["common.allPermissions", "全部权限"],
            ["common.onState", "开启"], ["common.onSchedulePicker", "执行日"],
        ] as const;
        for (const [key, expected] of cases) expect(chinese(key)).toEqual(expected);
        expect(chinese("widgets.nextHours", { hours: 24 })).toBe("未来 24 小时");
        expect(chinese("common.next")).toBe("下次执行");
    });

    it("shows the scope and outcome of a bulk action without rewriting the error detail", () => {
        const labels = { noun: "job", verb: "delete", verbPast: "deleted" };
        const result = { succeeded: ["a"], failed: [{ id: "b", error: "read-only: b" }] };
        expect(bulkCount(2, labels, chinese)).toBe("2 个备份任务");
        expect(bulkSummary(result, labels, chinese)).toBe("共 2 个备份任务，成功删除 1 项，失败 1 项");
        expect(bulkFailures(result, labels, chinese).note).toBe("共 2 项，成功 1 项");
        expect(bulkSummary(result, labels, english)).toBe("1 of 2 jobs deleted");
        expect(result.failed[0].error).toBe("read-only: b");
    });

    it("translates the setup preview and uses the connection noun for creation", () => {
        render(<LanguageProvider locale="zh-CN"><SetupPreview state={EMPTY_SETUP} draft={null} parts={["encryption", "notification"]} /></LanguageProvider>);
        for (const label of ["执行计划", "加密", "通知"]) expect(screen.getByText(label)).toBeInTheDocument();
        expect(chinese("common.create", { noun: chinese("common.databaseConnectionNoun") })).toBe("创建数据库连接");
    });

    it("describes only the granted actions and the full access of a platform admin", () => {
        const user = summarizeAccess([PERMISSIONS.STORAGE.READ, PERMISSIONS.STORAGE.DOWNLOAD, PERMISSIONS.STORAGE.RESTORE]);
        expect(permissionSentences(user, chinese)).toEqual(["可查看备份。", "可下载和恢复备份。", "无更改权限。"]);
        expect(permissionSentences(user, english).join(" ")).toContain("Downloads and restores backups");
        expect(permissionSentences(summarizeAccess([], true), chinese)[0]).toContain("今后新版本增加的权限");
    });

    it("substitutes untrusted names once and only localizes known field descriptions", () => {
        const source = "sales$&{target}";
        const target = "客户$1";
        expect(chinese("restore.rename", { source, target })).toContain(source);
        expect(chinese("restore.rename", { source, target })).toContain(target);
        expect(chinese.schema("Port")).toBe("端口");
        expect(chinese.schema("unrecognized error: Port")).toBe("unrecognized error: Port");
        expect(english.schema("Port")).toBe("Port");
        expect(chinese.schema("__proto__")).toBe("__proto__");
    });

    it("uses the provider for badges without changing user labels or filter values", () => {
        const { rerender } = render(<LanguageProvider locale="zh-CN">
            <ExecutionStatusBadge status="Partial" />
            <ExecutionStatusBadge status="Pending" />
            <ExecutionStatusBadge status="Success" label="Running" />
        </LanguageProvider>);
        expect(screen.getByText("部分成功")).toBeInTheDocument();
        expect(screen.getByText("排队中")).toBeInTheDocument();
        expect(screen.getByText("Running")).toBeInTheDocument();
        rerender(<LanguageProvider locale="en"><ExecutionStatusBadge status="Partial" /></LanguageProvider>);
        expect(screen.getByText("Partial")).toBeInTheDocument();
        const filterIds = (t: typeof chinese) => startedByOptions(runs, t).map(({ value, group }) => ({ value, group }));
        expect(filterIds(chinese)).toEqual(filterIds(english));
        expect(startedByOptions(runs, chinese)).toContainEqual({ group: "System", value: "schedule", label: "执行计划" });
    });

    it("uses the trigger identifier to distinguish built-in labels from identical actor names", () => {
        expect(starterLabel("schedule", "Schedule", chinese)).toBe("执行计划");
        expect(starterLabel("manual:Schedule", "Schedule", chinese)).toBe("Schedule");
        expect(starterLabel("api:By hand", "By hand", chinese)).toBe("By hand");
    });

    it("changes job labels and validation messages without changing form fields or error paths", () => {
        for (const mode of ["db", "dirs", "both"] as const) {
            const fields = (t: typeof chinese) => jobParts(mode, t).map(({ id, keys }) => ({ id, keys }));
            expect(fields(chinese)).toEqual(fields(english));
            expect(jobParts(mode, chinese).some((part) => part.label === "增量备份")).toBe(mode !== "db");
        }
        const issues = (t: typeof chinese) => localizedJobSchema(t).safeParse(jobDefaults(null)).error?.issues ?? [];
        expect(issues(chinese).map((issue) => issue.path)).toEqual(issues(english).map((issue) => issue.path));
        expect(issues(chinese)).toContainEqual(expect.objectContaining({ path: ["name"], message: "请为任务命名。" }));
    });

    it("keeps schedule times and cron fields intact when translating weekdays", () => {
        const schedule: SimpleSchedule = { ...DEFAULT_SCHEDULE, frequency: "weekly", days: [1], minute: 15 };
        expect(describeSimple(schedule, chinese)).toContain("星期一");
        expect(describeSimple(schedule, chinese)).toContain("03:15");
        expect(describeSimple(schedule, english)).toContain("Monday");
        expect(buildCron(schedule)).toBe("15 3 * * 1");
    });

    it("distinguishes a repeat from starting the whole job and handles quantities in both languages", () => {
        expect(runAgainLabel({}, chinese)).toBe("再次执行");
        expect(runAgainLabel({ someDatabases: true }, chinese)).toBe("执行整个任务");
        expect(restoreLabel(0, 0, 0, chinese)).toBe("恢复");
        expect(restoreLabel(1, 2, 3, chinese)).toBe("恢复 1 个数据库、2 个文件夹、3 个卷");
        expect(restoreLabel(1, 2, 3, english)).toBe("Restore 1 database, 2 folders, 3 volumes");
        expect([0, 1, 3].map((n) => chinese.count(n, "backup"))).toEqual(["0 份备份", "1 份备份", "3 份备份"]);
    });
});

describe("restore confirmation", () => {
    const row: DbRow = { id: "0", source: "shop", target: "shop", picked: true, size: null, thereSize: null, outcome: "overwrite" };

    it("counts cleared volumes separately from same-name replacement and database overwrites", () => {
        const outcomes = ["replaces", "emptied", "emptied", "empty"] as const;
        expect(restoreSummary([row], [...outcomes], null, chinese))
            .toBe("将覆盖 1 个数据库，将覆盖 1 个文件夹中的同名文件，恢复前将清空 2 个卷。此操作无法撤销。");
        expect(restoreSummary([row], [...outcomes], null, english)).toContain("Empties 2 volumes before restoring");
    });

    it("never describes an unchecked destination as safe or new", () => {
        const unknown: DbRow = { ...row, outcome: "unverified" };
        const warning = chinese("restore.notChecked");
        expect(restoreSummary([unknown], [], null, chinese)).toContain(warning);
        expect(restoreSummary([row], ["unverified"], null, chinese)).toContain(warning);
        expect(restoreSummary([], [], { name: "shop_copy" }, chinese)).toContain(warning);
        expect(databaseSentence([unknown], chinese)).toContain("尚未检查");
        expect(restoreSummary([{ ...row, outcome: "new" }], ["empty"], null, chinese)).toBe("不会覆盖现有数据");
    });
});
