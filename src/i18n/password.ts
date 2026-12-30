import {
    checkPassword, describePolicy, MAX_PASSWORD_LENGTH, passwordProblem,
    type PasswordCheck, type PasswordOwner, type PasswordRules,
} from "@/lib/auth/password-policy";
import type { Translate } from "./translate";

/** Keep the checklist, settings preview and first unmet rule in the same words. */
export function passwordRule(check: PasswordCheck, rules: PasswordRules, t: Translate): string {
    if (t.locale === "en") return check.label;
    switch (check.id) {
        case "length": return t("auth.ruleLength", { length: rules.minLength });
        case "letters": return rules.upper && rules.lower ? t("auth.ruleUpperLower") : rules.upper ? t("auth.ruleUpper") : t("auth.ruleLower");
        case "digits": return t("auth.ruleNumber");
        case "special": return t("auth.ruleSpecial", { count: rules.special });
        case "notName": return t("auth.ruleOwner");
    }
}

export function policyDescription(rules: PasswordRules, t: Translate): string {
    if (t.locale === "en") return describePolicy(rules);
    const requirements = checkPassword("", rules).map((check) => passwordRule(check, rules, t));
    return t("auth.policySummary", { rules: requirements.join("，") });
}

export function localizedPasswordProblem(password: string, rules: PasswordRules, owner: PasswordOwner, t: Translate): string | null {
    const problem = passwordProblem(password, rules, owner);
    if (!problem || t.locale === "en") return problem;
    if (password.length > MAX_PASSWORD_LENGTH) return t("users.thePasswordCanHaveAtMost", { LENGTH: MAX_PASSWORD_LENGTH });
    const missing = checkPassword(password, rules, owner).find((check) => !check.met);
    return missing ? t("auth.policySummary", { rules: passwordRule(missing, rules, t) }) : problem;
}
