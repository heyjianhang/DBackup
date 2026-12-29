import { getTranslations } from "@/i18n/server";
import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { PageProblem, PageProblemScreen } from "@/components/layout/page-problem";
import { Button } from "@/components/ui/button";

/** Any address no page answers, like an old bookmark or a typo. */
export default async function NotFound() {
    const t = await getTranslations();
    return (
        <PageProblemScreen>
            <PageProblem
                icon={MapPinOff}
                title={t("common.thisPageDoesNotExist")}
                className="w-full max-w-lg"
                actions={
                    <Button asChild>
                        <Link href="/dashboard">{t("common.goToTheOverview")}</Link>
                    </Button>
                }
            >
                {t("common.theAddressMayBeOldOr")}
            </PageProblem>
        </PageProblemScreen>
    );
}
