"use client";

import { useTranslations } from "@/i18n/client";
import { Section } from "@/components/adapter/connection-details-sections";
import { Notice } from "@/components/dashboard/storage/restore/restore-parts";
import type { SsoProviderRow } from "@/services/sso/sso-providers-types";
import { BelongsTo } from "./sign-in-cells";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
            <dd className="mt-1 text-sm leading-relaxed">{children}</dd>
        </div>
    );
}

const Mono = ({ children }: { children: React.ReactNode }) => <span className="font-mono text-xs font-medium">{children}</span>;

/** How the login page reaches a provider. */
function Reach({ provider, redirected }: { provider: SsoProviderRow; redirected: boolean }) {
    const t = useTranslations();
    if (provider.tenant) {
        return provider.domain
            ? <>{t("signin.anEmailOf")} <Mono>{provider.domain}</Mono> {t("signin.onTheLoginPageItNever")}</>
            : <>{t("signin.nobodyYetAProviderOfA")}</>;
    }
    return (
        <>
            {t("signin.aButtonOnTheLoginPage")}
            {provider.domain && <>{t("signin.andAnEmailOf")} <Mono>{provider.domain}</Mono> {t("signin.goesStraightToIt")}</>}.
            {redirected && t("signin.theLoginPageSendsEveryoneStraight")}
        </>
    );
}

/** Where the people a provider adds land, and what happens to an account that signs in through it for the first time. */
function Land({ provider, multiTenant }: { provider: SsoProviderRow; multiTenant: boolean }) {
    const t = useTranslations();
    if (!provider.allowProvisioning) {
        return provider.tenant
            ? <>{t("signin.nobodyNewOnlyMembersOf")} {provider.tenant.name} {t("signin.signInThroughItAnyoneElse")}</>
            : <>{t("signin.nobodyNewOnlyPeopleWithAn")}</>;
    }
    if (!provider.group) {
        return (
            <Notice tone="warning" title={t("signin.addedWithoutAGroup")}>
                {provider.name} {t("signin.addsSomeoneOnTheirFirstSign")}
            </Notice>
        );
    }
    if (!multiTenant) return <>{provider.name} {t("signin.addsSomeoneOnTheirFirstSignSignInWho")} <span className="font-medium">{provider.group.name}</span>.</>;
    return (
        <>
            {t("signin.in")} <BelongsTo tenant={provider.landsIn} className="mx-0.5 align-middle" /> {t("signin.withTheGroup")} <span className="font-medium">{provider.group.name}</span>{t("signin.theyReachNoOtherTenantUntil")}
            {provider.tenant && provider.domain && <> {t("signin.anAccountOf")} <Mono>{provider.domain}</Mono> {t("signin.thatSignsInThroughItFor")} {provider.tenant.name} {t("signin.withThatGroupToo")}</>}
        </>
    );
}

interface WhoSignsInProps {
    provider: SsoProviderRow;
    /** More than one tenant, so the provider belongs to the platform or to one of them. */
    multiTenant: boolean;
    /** OIDC_AUTO_REDIRECT names the provider. */
    redirected: boolean;
    /** The viewer may change it, so the head says how. */
    editable: boolean;
}

/** Who a provider belongs to, who reaches it, where new people land and who manages it, in the panel of a provider. */
export function WhoSignsIn({ provider, multiTenant, redirected, editable }: WhoSignsInProps) {
    const t = useTranslations();
    return (
        <Section title={t("signin.whoSignsIn")} aside={editable ? t("common.editToChange") : undefined}>
            <dl className="space-y-3.5">
                {multiTenant && (
                    <Fact label={t("signin.belongsTo")}>
                        <BelongsTo tenant={provider.tenant} />
                    </Fact>
                )}
                <Fact label={t("signin.whoReachesIt")}>
                    <Reach provider={provider} redirected={redirected && !provider.tenant} />
                </Fact>
                <Fact label={t("signin.whereNewPeopleLand")}>
                    <Land provider={provider} multiTenant={multiTenant} />
                </Fact>
                {multiTenant && <Fact label={t("signin.whoManagesIt")}>{t("signin.thePlatformAdminsUnderPlatformUsers")}</Fact>}
            </dl>
        </Section>
    );
}
