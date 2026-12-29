"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { ArrowRightToLine, Building2, Fingerprint, Globe, Link2, Lock, LogIn, Mail, RectangleEllipsis } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listed } from "@/components/dashboard/users/user-strip";
import { listWords } from "@/lib/auth/access-summary";
import type { SsoProvidersModel } from "@/services/sso/sso-providers-types";

/** "3 through Authentik, 1 through Pocket ID", the two that link the most. */
function linkedLine(linkedBy: SsoProvidersModel["stats"]["linkedBy"], t = english): string {
    const shown = linkedBy.slice(0, 2).map((entry) => t("signin.through", { count: entry.count, name: entry.name }));
    return linkedBy.length > 2 ? t("common.andMoreConnectionSharingCells", { count: shown.join(", ") }) : shown.join(", ");
}

/**
 * The numbers above the providers: which are on, who is linked, who has no other way in, and the
 * other ways. With more than one tenant it counts the buttons of the login page and the tenants
 * with a provider of their own in place of who has no other way in and the sign-ins.
 */
export function SignInStrip({ model }: { model: SsoProvidersModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const off = stats && stats.disabled.length > 0 ? t("common.offSignInPart", { count: listWords(stats.disabled) }) : "";
    const providers = {
        label: t("signin.providers"),
        icon: model && model.tenants.length > 1 ? LogIn : Building2,
        value: stats ? stats.providers.toLocaleString() : "-",
        extra: stats ? (stats.providers === 0 ? t("common.noneYetConnectionStrip") : t("signin.on", { enabled: stats.enabled, off })) : " ",
    };
    const linked = {
        label: t("signin.linkedPeople"),
        icon: Link2,
        value: stats ? stats.linked.toLocaleString() : "-",
        extra: stats ? (stats.linked === 0 ? t("common.nobodyYet") : linkedLine(stats.linkedBy, t)) : " ",
    };
    const password = {
        label: t("signin.passwordSignIn"),
        icon: RectangleEllipsis,
        value: model ? (model.passwordSignIn ? "On" : "Off") : "-",
        extra: model ? (model.passwordSignIn ? t("signin.dISABLEEMAILLOGINIsNotSet") : t("signin.dISABLEEMAILLOGINIsSet")) : " ",
    };
    if (model && stats && model.tenants.length > 1) {
        return (
            <ExplorerStrip joined
                cells={[
                    providers,
                    {
                        label: t("signin.onTheLoginPage"),
                        icon: Globe,
                        value: stats.onLoginPage.length.toLocaleString(),
                        extra: stats.onLoginPage.length === 0 ? t("signin.noButtonOnlyTheEmail") : t("signin.theProvidersOfThePlatform", { listWords: listWords(stats.onLoginPage) }),
                    },
                    {
                        label: t("signin.tenantsWithTheirOwn"),
                        icon: Building2,
                        value: stats.tenantsWithOwn.toLocaleString(),
                        extra: stats.byEmail.length === 0 ? t("signin.reachedByTheEmailOfTheir") : t("signin.reachTheirProviderByTheEmail", { listWords: listWords(stats.byEmail) }),
                    },
                    linked,
                    password,
                ]}
            />
        );
    }
    return (
        <ExplorerStrip joined
            cells={[
                providers,
                linked,
                {
                    label: t("signin.onlyThroughAProvider"),
                    icon: Lock,
                    value: stats ? stats.onlyThrough.length.toLocaleString() : "-",
                    extra: stats
                        ? stats.onlyThrough.length === 0
                            ? t("signin.everyoneHasAnotherWayIn")
                            : t("signin.noPasswordOrPasskey", { listed: listed(stats.onlyThrough, t), inflection: stats.onlyThrough.length === 1 ? "has" : "have" })
                        : " ",
                },
                {
                    label: t("signin.signInsThroughThem"),
                    icon: LogIn,
                    value: stats ? stats.signIns.toLocaleString() : "-",
                    extra: t("common.inTheLast30Days"),
                },
                password,
            ]}
        />
    );
}

/**
 * What else decides how people sign in, under the list: passkeys, the login page and the
 * automatic redirect, and for someone who is no platform admin why nothing can be changed.
 */
export function SignInFoot({ model, canManage }: { model: SsoProvidersModel; canManage: boolean }) {
    const t = useTranslations();
    // Only the providers of the platform are buttons, those of tenants are reached by the email.
    const on = model.stats.onLoginPage;
    const byEmail = model.stats.byEmail;
    const target = model.autoRedirect ? model.providers.find((provider) => provider.providerId === model.autoRedirect) : undefined;
    const redirect = !model.autoRedirect
        ? t("signin.noAutomaticRedirectOIDCAUTOREDIRECT")
        : !target
          ? t("signin.oIDCAUTOREDIRECTNamesWhichIs", { autoRedirect: model.autoRedirect })
          : target.tenant
            ? t("signin.oIDCAUTOREDIRECTNamesAProvider", { name: target.name })
            : target.enabled
              ? t("signin.theLoginPageGoesStraightTo", { name: target.name })
              : t("signin.oIDCAUTOREDIRECTNamesWhichIsSignInStrip", { name: target.name });
    const items = [
        { icon: Fingerprint, text: model.passkeys ? t("signin.passkeysOn") : t("signin.passkeysOffInTheSettings") },
        { icon: LogIn, text: on.length > 0 ? t("signin.theLoginPageShows", { listWords: listWords(on) }) : t("signin.theLoginPageShowsNoProvider") },
        ...(byEmail.length > 0 ? [{ icon: Mail, text: t("signin.tenantSProviderFromTheEmail", { listWords: listWords(byEmail), inflection: byEmail.length === 1 ? "reaches its" : "reach their" }) }] : []),
        { icon: ArrowRightToLine, text: redirect },
        ...(canManage ? [] : [{ icon: Lock, text: t("signin.onlyAPlatformAdminAddsAnd") }]),
    ];
    return (
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 px-1 pt-1 text-xs text-muted-foreground md:pt-3">
            {items.map(({ icon: Icon, text }) => (
                <li key={text} className="flex min-w-0 items-center gap-1.5">
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">{text}</span>
                </li>
            ))}
        </ul>
    );
}
