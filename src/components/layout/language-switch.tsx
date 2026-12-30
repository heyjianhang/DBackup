"use client";

import { Languages } from "lucide-react";
import { LANGUAGE_COOKIE } from "@/i18n/locale";
import { useTranslations } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function LanguageSwitch() {
    const { locale } = useTranslations();
    const next = locale === "en" ? "zh-CN" : "en";
    const label = next === "zh-CN" ? "切换至简体中文" : "Switch to English";

    const switchLanguage = () => {
        document.cookie = `${LANGUAGE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
        // Refresh the server components, page titles and client state together on the same URL.
        window.location.reload();
    };

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button type="button" variant="ghost" size="sm" lang={next} aria-label={label} onClick={switchLanguage}
                    className="h-7.5 gap-1 rounded-md px-2 text-xs">
                    <Languages aria-hidden="true" className="size-4" />
                    <span className="hidden sm:inline">{next === "zh-CN" ? "中文" : "EN"}</span>
                </Button>
            </TooltipTrigger>
            <TooltipContent lang={next}>{label}</TooltipContent>
        </Tooltip>
    );
}
