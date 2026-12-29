import { english, localized } from "@/i18n/translate";
import { domainOfEmail } from "@/lib/auth/sso-domain";

/**
 * What went wrong at a sign-in, in the words of the login page. The page says it at the field or
 * on top of the step, where it stays until the next try, instead of in a message that disappears.
 */

export interface LoginProblem {
    title: string;
    text: string;
}

/** An error as better-auth hands it to `onError`. */
export interface AuthError {
    status?: number;
    code?: string;
    message?: string;
}

/** The answers a provider sends back in `?error=`, set by the sign-in hooks. */
const localizedSsoProblems = localized<Record<string, LoginProblem>>((t) => ({
    sso_signup_disabled: {
        title: t("auth.noAccountHereYet"),
        text: t("auth.theProviderKnowsYouButThis"),
    },
    sso_user_not_found: { title: t("auth.noAccountForThisEmail"), text: t("auth.nobodyHereSignsInWithThe") },
    sso_access_denied: { title: t("auth.accessDenied"), text: t("auth.theProviderDidNotLetYou") },
    sso_account_not_linked: {
        title: t("auth.accountNotLinked"),
        text: t("auth.anAccountWithThisEmailExists"),
    },
    sso_email_unconfirmed: {
        title: t("auth.emailNotConfirmed"),
        text: t("auth.anAccountHereHasThisEmail"),
    },
    sso_link_mismatch: {
        title: t("auth.accountNotConnected"),
        text: t("auth.thisIdentityBelongsToAnotherAccount"),
    },
    sso_tenant_not_member: {
        title: t("auth.notAMemberHereYet"),
        text: t("auth.thisProviderSignsInOnlyThe"),
    },
    sso_tenant_refused: {
        title: t("auth.notThroughThisProvider"),
        text: t("auth.thisProviderSignsInOnlyEmails"),
    },
    sso_tenant_shared_account: {
        title: t("auth.notThroughThisProvider"),
        text: t("auth.thisProviderSignsInOnlyAccounts"),
    },
    sso_tenant_domain: {
        title: t("auth.yourOrganizationHasItsOwnSign"),
        text: t("auth.yourEmailBelongsToAnOrganization"),
    },
    sso_error: { title: t("auth.signInFailed"), text: t("auth.theProviderAnsweredWithAnError") },
}));

export function ssoProblem(code: string, t = english): LoginProblem {
    return localizedSsoProblems(t)[code] ?? localizedSsoProblems(t).sso_error;
}

const localizedTooMany = localized((t) => t("auth.tooManyTriesFromHereWait"));

/** Whether better-auth asks for the second factor next instead of failing. */
export function needsSecondFactor(error: AuthError): boolean {
    return error.code === "TWO_FACTOR_REQUIRED" || /2FA|two.factor/i.test(error.message ?? "");
}

/** The sentence under the password field after a sign-in failed. */
export function signInError(error: AuthError, t = english): string {
    if (error.status === 429) return localizedTooMany(t);
    if (error.code === "INVALID_EMAIL_OR_PASSWORD" || error.status === 401) return t("auth.theEmailOrThePasswordIs");
    return error.message || t("auth.theSignInFailedTryAgain");
}

/** The sentence under the code field after a second factor failed. */
export function codeError(error: AuthError, backup: boolean, t = english): string {
    if (error.status === 429) return localizedTooMany(t);
    if (/expired/i.test(error.code ?? "") || /expired/i.test(error.message ?? "")) return t("auth.theSignInTookTooLong");
    if (error.status === 401 || /INVALID/.test(error.code ?? "")) return backup ? t("auth.thisBackupCodeIsWrongOr") : t("auth.theCodeIsWrongTakeThe");
    return error.message || t("auth.theCodeCouldNotBeChecked");
}

/** The provider an email belongs to by its domain, if one claims it. */
export function providerOfEmail<T extends { domain: string | null }>(providers: T[], email: string): T | undefined {
    const domain = domainOfEmail(email);
    if (!domain) return undefined;
    return providers.find((provider) => provider.domain?.toLowerCase() === domain);
}
