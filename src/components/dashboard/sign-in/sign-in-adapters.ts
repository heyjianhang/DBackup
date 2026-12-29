/**
 * What the SSO tab says about each provider type: its name, what it asks for, and what to set
 * up on the side of the provider. The fields themselves come with the page model.
 */

import { english, localized } from "@/i18n/translate";
import { OIDC_SCOPES } from "@/lib/auth/oidc-scopes";

export interface AdapterCopy {
    name: string;
    /** One line on its card in the first step of New provider. */
    needs: string;
    /** The three steps beside the fields, the second one names the callback URL below them. */
    setup: [string, string, string];
}

const localizedCopy = localized<Record<string, AdapterCopy>>((t) => ({
    authentik: {
        name: "Authentik",
        needs: t("signin.theBaseURLAndTheSlug"),
        setup: [
            t("signin.createAnOAuth2OpenIDProviderAnd"),
            t("signin.pasteThisCallbackURLAsThe"),
            t("signin.copyTheClientIDAndSecret"),
        ],
    },
    authelia: {
        name: "Authelia",
        needs: t("signin.theURLOfAutheliaIsEnough"),
        setup: [
            t("signin.addAClientForDBackupTo"),
            t("signin.putThisCallbackURLInIts"),
            t("signin.copyItsClientIDAndThe"),
        ],
    },
    keycloak: {
        name: "Keycloak",
        needs: t("signin.theURLOfKeycloakAndThe"),
        setup: [
            t("signin.createAnOpenIDConnectClientNamed"),
            t("signin.addThisCallbackURLToIts"),
            t("signin.copyItsClientIDAndTheSignInAdapters"),
        ],
    },
    "pocket-id": {
        name: "Pocket ID",
        needs: t("signin.theURLOfPocketIDIs"),
        setup: [
            t("signin.createAnOIDCClientNamedDBackup"),
            t("signin.pasteThisCallbackURLAsIts"),
            t("signin.copyItsClientIDAndSecret"),
        ],
    },
    generic: {
        name: t("signin.anyOpenIDConnectProvider"),
        needs: t("signin.theIssuerAndEveryEndpointBy"),
        setup: [
            t("signin.createAnOpenIDConnectClientFor"),
            t("signin.allowThisCallbackURLAsIts"),
            t("signin.copyItsClientIDAndSecret"),
        ],
    },
}));

/** The types with a card of their own in the first step, the generic one comes last on its own. */
export const NAMED_ADAPTERS = ["authentik", "authelia", "keycloak", "pocket-id"];

export const GENERIC_ADAPTER = "generic";

/** What DBackup asks a provider for. */
export const SSO_SCOPES = OIDC_SCOPES.join(" ");

export function adapterCopy(adapterId: string, fallbackName = adapterId, t = english): AdapterCopy {
    return localizedCopy(t)[adapterId] ?? { name: fallbackName, needs: "", setup: localizedCopy(t).generic.setup };
}

/** The name a provider of this type gets by itself, "OpenID Connect" for the generic one. */
export const defaultName = (adapterId: string, t = english) => (adapterId === GENERIC_ADAPTER ? "OpenID Connect" : adapterCopy(adapterId, undefined, t).name);

/** The provider ID a new provider gets: its type, with a number once that is taken. */
export function freeProviderId(adapterId: string, taken: readonly string[]): string {
    const used = new Set(taken);
    if (!used.has(adapterId)) return adapterId;
    let number = 2;
    while (used.has(`${adapterId}-${number}`)) number += 1;
    return `${adapterId}-${number}`;
}
