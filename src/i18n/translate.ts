import type { Locale } from "./locale";
import units from "./units.zh-CN.json";
import schemaText from "./schema.zh-CN.json";
import { en, zh } from "./messages";

export type MessageKey = keyof typeof en;
type Values = Readonly<Record<string, unknown>>;

export interface Translate {
    (key: MessageKey, values?: Values): string;
    readonly locale: Locale;
    unit: (value: number, noun: string, plural?: string) => string;
    count: (value: number, noun: string, plural?: string) => string;
    /** Only for labels, field descriptions and validation messages defined by the application. */
    schema: (source: string) => string;
}

function makeTranslator(locale: Locale, messages: typeof en): Translate {
    function translate(key: MessageKey, values?: Values): string {
        const text = messages[key] ?? en[key];
        if (!values) return text;
        // Substitute once. A database name or file path can itself contain braces or dollar signs.
        return text.replace(/\{(\w+)\}/g, (token, name: string) =>
            Object.hasOwn(values, name) ? String(values[name]) : token,
        );
    }
    const schema = (source: string): string => locale === "zh-CN" && Object.hasOwn(schemaText, source)
        ? schemaText[source as keyof typeof schemaText]
        : source;
    function unit(value: number, noun: string, plural = `${noun}s`) {
        if (locale === "en") return value === 1 ? noun : plural;
        return Object.hasOwn(units, noun) ? units[noun as keyof typeof units] : noun;
    }
    function count(value: number, noun: string, plural?: string) {
        return `${value.toLocaleString(locale)} ${unit(value, noun, plural)}`;
    }
    return Object.assign(translate, { locale, schema, count, unit });
}

export const english = makeTranslator("en", en);
const chinese = makeTranslator("zh-CN", zh);

export function translator(locale: Locale): Translate {
    return locale === "zh-CN" ? chinese : english;
}

/** Share immutable UI definitions, such as navigation and form sections, across renders of the same language. */
export function localized<T>(build: (t: Translate) => T) {
    const definitions = new Map<Translate, T>();
    return (t: Translate) => {
        if (!definitions.has(t)) definitions.set(t, build(t));
        return definitions.get(t)!;
    };
}
