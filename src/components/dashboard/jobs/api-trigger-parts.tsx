"use client";

import { permissionSentences } from "@/i18n/access";
import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { ApiKeyFormDialog } from "@/components/dashboard/api-keys/api-key-form-dialog";
import { ExecutionStatusBadge } from "@/components/dashboard/widgets/execution-status";
import { useCan, useViewerPermissions } from "@/components/permissions/permissions-context";
import { Button } from "@/components/ui/button";
import { CodeBlock, MarkedText, type CodeMark } from "@/components/ui/code-block";
import { usePageModel } from "@/hooks/use-page-model";
import { summarizeAccess } from "@/lib/auth/access-summary";
import { AVAILABLE_PERMISSIONS, PERMISSIONS } from "@/lib/auth/permissions";
import { COPY_FAILED, copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import type { ApiKeysModel } from "@/services/auth/api-keys-types";
import { PIPELINE_SECRETS, RESPONSE_EXAMPLES, TRIGGER_PERMISSIONS, curlTrigger, statusUrl, triggerUrl, type TriggerExample, type TriggerTarget } from "./api-trigger-examples";

/** A key made in the dialog. It lives only as long as the dialog is open. */
export interface CreatedKey {
    name: string;
    key: string;
    /** What it may do, as it was saved. */
    permissions: string[];
}

const ALL_PERMISSIONS = AVAILABLE_PERMISSIONS.map((permission) => permission.id);

/** Where the API Keys tab of Access Management opens. */
export const API_KEYS_HREF = "/dashboard/users?tab=apikeys";

const localizedStatuses = localized((t) => [
    { status: "Pending", meaning: t("jobs.waitsForASlotInThe") },
    { status: "Running", meaning: t("jobs.withItsProgressAndStage") },
    { status: "Success", meaning: "done" },
    { status: "Partial", meaning: t("jobs.doneButPartOfItFailed") },
    { status: "Failed", meaning: t("jobs.withTheError") },
    { status: "Cancelled", meaning: t("jobs.stoppedByHand") },
]);

/** An icon button that copies a value, with a check once it did. `label` names the value for screen readers. */
export function CopyButton({ value, label }: { value: string; label: string }) {
    const t = useTranslations();
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        if (!(await copyToClipboard(value))) {
            toast.error(COPY_FAILED);
            return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    return (
        <Button type="button" variant="ghost" className="size-8 shrink-0 p-0" onClick={copy} aria-label={copied ? t("common.copiedApiTriggerParts", { label }) : t("check.copy", { label })}>
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5 text-muted-foreground" />}
        </Button>
    );
}

/** One line of a frame: what it is, the value to copy, and Copy at the end. */
function CopyRow({ lead, value, shown, note, label }: { lead: React.ReactNode; value: string; shown?: React.ReactNode; note?: string; label: string }) {
    return (
        <div className="flex min-w-0 items-center gap-3 py-1.5 pr-1.5 pl-3">
            {lead}
            <span className="min-w-0 flex-1 truncate font-mono text-xs" title={value}>
                {shown ?? value}
            </span>
            {note && <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{note}</span>}
            <CopyButton value={value} label={label} />
        </div>
    );
}

const Method = ({ verb }: { verb: string }) => (
    <span className="inline-flex h-5.5 w-12 shrink-0 items-center justify-center rounded-md border bg-muted font-mono text-[11px] font-semibold">{verb}</span>
);

const RowLabel = ({ children }: { children: React.ReactNode }) => <span className="w-12 shrink-0 text-xs text-muted-foreground">{children}</span>;

const Frame = ({ children }: { children: React.ReactNode }) => <div className="min-w-0 divide-y rounded-lg border">{children}</div>;

const Permission = ({ name }: { name: string }) => <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">{name}</code>;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
    return (
        <section className="min-w-0 space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
                <h4 className="text-sm font-medium">{title}</h4>
                {hint && <span className="min-w-0 truncate text-xs text-muted-foreground">{hint}</span>}
            </div>
            {children}
        </section>
    );
}

const triggerRow = (target: TriggerTarget, t = english) => (
    <CopyRow lead={<Method verb="POST" />} value={triggerUrl(target)} note={t("jobs.startsARun")} label={t("jobs.theURLThatStartsARun")} />
);

const statusRow = (target: TriggerTarget, t = english) => (
    <CopyRow lead={<Method verb="GET" />} value={statusUrl(target.baseUrl)} note={t("jobs.itsStatus")} label={t("jobs.theURLOfARunS")} />
);

/** The statuses of a run with what each one means. Only the last four end it. */
function StatusList() {
    const t = useTranslations();
    return (
        <ul className="grid gap-1.5">
            {localizedStatuses(t).map(({ status, meaning }) => (
                <li key={status} className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="w-24 shrink-0">
                        <ExecutionStatusBadge status={status} label={status} still />
                    </span>
                    {meaning}
                </li>
            ))}
        </ul>
    );
}

/** The two requests, the key they need and what they answer. */
export function OverviewPart({ target, mark }: { target: TriggerTarget; mark: CodeMark }) {
    const t = useTranslations();
    const canSeeKeys = useCan(PERMISSIONS.API_KEYS.READ);
    const header = `Authorization: Bearer ${target.apiKey}`;
    return (
        <>
            <Section title={t("common.endpoints")}>
                <Frame>
                    {triggerRow(target, t)}
                    {statusRow(target, t)}
                    <CopyRow lead={<RowLabel>{t("common.job")}</RowLabel>} value={target.jobId} label={t("jobs.theJobID")} />
                </Frame>
            </Section>
            <Section title={t("common.theKey")}>
                <Frame>
                    <div className="flex items-start gap-3 p-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true">
                            <KeyRound className="size-4" />
                        </span>
                        <div className="grid min-w-0 flex-1 gap-2 text-sm">
                            <p>
                                {t("jobs.everyRequestSendsAnAPIKey")} <Permission name={TRIGGER_PERMISSIONS[0]} /> {t("jobs.toStartTheJobAnd")}{" "}
                                <Permission name={TRIGGER_PERMISSIONS[1]} /> {t("jobs.toFollowItsRun")}
                            </p>
                        </div>
                        {canSeeKeys && (
                            <Button asChild variant="outline" size="sm" className="shrink-0">
                                <Link href={API_KEYS_HREF}>
                                    <ArrowUpRight />
                                    {t("common.apiKeys")}
                                </Link>
                            </Button>
                        )}
                    </div>
                    <CopyRow lead={<RowLabel>{t("jobs.header")}</RowLabel>} value={header} shown={<MarkedText text={header} mark={mark} />} label={t("jobs.theHeader")} />
                </Frame>
            </Section>
            <Section title={t("common.response")} hint={t("jobs.thenAskUntilTheRunHas")}>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                    <CodeBlock name="POST …/run" code={RESPONSE_EXAMPLES.trigger} language="json" />
                    <StatusList />
                </div>
            </Section>
        </>
    );
}

function Step({ number, title, text, done = false, children }: { number: number; title: string; text: string; done?: boolean; children: React.ReactNode }) {
    return (
        <li className="flex gap-3.5">
            <span
                className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    done ? "border-success/50 bg-success/12 text-success" : "bg-muted",
                )}
                aria-hidden="true"
            >
                {done ? <Check className="size-3.5" strokeWidth={2.5} /> : number}
            </span>
            <div className="grid min-w-0 flex-1 gap-2.5 pt-1">
                <div className="grid gap-0.5">
                    <p className={cn("text-sm font-semibold", done && "text-success")}>{title}</p>
                    <p className="text-sm text-muted-foreground">{text}</p>
                </div>
                {children}
            </div>
        </li>
    );
}

interface SetupPartProps {
    target: TriggerTarget;
    mark: CodeMark;
    jobName: string;
    created: CreatedKey | null;
    onCreated: (key: CreatedKey) => void;
    icon: React.ReactNode;
}

/** A key, the request that starts the job and the one that follows its run, one step each. */
export function SetupPart({ target, mark, jobName, created, onCreated, icon }: SetupPartProps) {
    const t = useTranslations();
    const canCreate = useCan(PERMISSIONS.API_KEYS.WRITE);
    const canSeeKeys = useCan(PERMISSIONS.API_KEYS.READ);
    const viewerPermissions = useViewerPermissions() ?? ALL_PERMISSIONS;
    const [creating, setCreating] = useState(false);
    // The keys there are keep the name of the new one free, so the dialog waits for them.
    const { model: keys } = usePageModel<ApiKeysModel>(creating && canSeeKeys ? "/api/api-keys" : null, "The API keys could not be loaded.");

    return (
        <>
            <ol className="grid gap-6">
                {created ? (
                    <Step number={1} done title={t("jobs.keyCreated", { name: created.name })} text={permissionSentences(summarizeAccess(created.permissions), t).join(" ")}>
                        <div className="overflow-hidden rounded-lg border border-success/35 bg-success/5">
                            <div className="flex min-w-0 items-center gap-3 py-1.5 pr-1.5 pl-3">
                                <span className="min-w-0 flex-1 truncate font-mono text-xs text-success">{created.key}</span>
                                <CopyButton value={created.key} label={t("jobs.theNewKey")} />
                            </div>
                            <p className="border-t border-success/25 px-3 py-2 text-xs text-muted-foreground">
                                {t("jobs.dBackupShowsItOnlyThisOnce")}
                            </p>
                        </div>
                    </Step>
                ) : (
                    <Step
                        number={1}
                        title={t("jobs.anAPIKey")}
                        text={t("jobs.scriptsSignInWithAKey", { detail: canCreate ? t("jobs.createKeyMakesOneWithBoth") : "" })}
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            {TRIGGER_PERMISSIONS.map((permission) => (
                                <Permission key={permission} name={permission} />
                            ))}
                        </div>
                        {(canCreate || canSeeKeys) && (
                            <div className="flex flex-wrap items-center gap-2">
                                {canCreate && (
                                    <Button type="button" tone="create" size="sm" onClick={() => setCreating(true)}>
                                        <Plus />
                                        {t("common.createKey")}
                                    </Button>
                                )}
                                {canSeeKeys && (
                                    <Button asChild variant="ghost" size="sm">
                                        <Link href={API_KEYS_HREF}>
                                            <ArrowUpRight />
                                            {t("common.apiKeys")}
                                        </Link>
                                    </Button>
                                )}
                            </div>
                        )}
                    </Step>
                )}
                <Step number={2} title={t("jobs.startTheJob")} text={t("jobs.oneRequestStartsARunAnd")}>
                    <Frame>{triggerRow(target, t)}</Frame>
                    <CodeBlock name="curl" code={curlTrigger(target)} language="bash" icon={icon} mark={mark} />
                </Step>
                <Step number={3} title={t("jobs.waitForTheResult")} text={t("jobs.askForTheRunEveryFew")}>
                    <Frame>{statusRow(target, t)}</Frame>
                    <div className="flex flex-wrap gap-1.5">
                        {localizedStatuses(t).map(({ status }) => (
                            <ExecutionStatusBadge key={status} status={status} label={status} still />
                        ))}
                    </div>
                </Step>
            </ol>
            {canCreate && (
                <ApiKeyFormDialog
                    open={creating && (!canSeeKeys || keys !== null)}
                    mode={{ kind: "create" }}
                    keys={keys?.keys ?? []}
                    viewerPermissions={viewerPermissions}
                    onOpenChange={setCreating}
                    preset={{ templateId: "ci", name: `API trigger for ${jobName}` }}
                    onCreated={(key) => onCreated({ name: key.name, key: key.rawKey, permissions: key.permissions })}
                />
            )}
        </>
    );
}

/** A script or a pipeline: what it needs, its files, and the secrets a pipeline reads. */
export function ExamplePart({ example, target, mark, icon }: { example: TriggerExample; target: TriggerTarget; mark: CodeMark; icon: React.ReactNode }) {
    const t = useTranslations();
    return (
        <>
            {example.files.map((file, index) => (
                <div key={index} className="min-w-0 space-y-2">
                    {file.title && <h4 className="text-sm font-medium">{file.title}</h4>}
                    <CodeBlock name={file.name} code={file.code(target)} language={file.language} icon={icon} mark={mark} />
                    {file.note && <p className="text-xs text-muted-foreground">{file.note}</p>}
                </div>
            ))}
            {example.secrets && (
                <Section title={t("jobs.itsSecrets")} hint={t("jobs.theKeyNeverGoesIntoThe")}>
                    <Frame>
                        <CopyRow lead={<span className="w-32 shrink-0 font-mono text-xs text-muted-foreground">{PIPELINE_SECRETS[0]}</span>} value={target.baseUrl} label={t("jobs.theAddress")} />
                        <CopyRow
                            lead={<span className="w-32 shrink-0 font-mono text-xs text-muted-foreground">{PIPELINE_SECRETS[1]}</span>}
                            value={target.apiKey}
                            shown={<MarkedText text={target.apiKey} mark={mark} />}
                            label={t("jobs.theKey")}
                        />
                    </Frame>
                </Section>
            )}
            {example.group === "script" && example.id !== "curl" && (
                <p className="text-xs text-muted-foreground">{t("jobs.endsWith0AfterSuccess2")}</p>
            )}
        </>
    );
}
