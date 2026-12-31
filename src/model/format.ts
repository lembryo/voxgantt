import { dayToDate } from "./dates"
import type { HeaderTier } from "./timeline"

export type DateFormatter = {
    /** 5/1 */
    short: (day: number) => string
    /** 2026年5月1日(金) / Fri, May 1, 2026 */
    full: (day: number) => string
    /** 金 / F */
    weekday: (day: number) => string
    /** 1 */
    date: (day: number) => string
    /** 5月 / May */
    month: (day: number) => string
    /** 5/1 – 5/10（1 日だけなら 5/1） */
    range: (start: number, end: number) => string
    /** 見出しのまとまりの文字。 */
    tier: (unit: HeaderTier["unit"], day: number) => string
}

/** 使える言語名にする。"ja_JP" のような書き方は直し、読めないものは英語にする。 */
export const resolveLocale = (locale = "en"): string => {
    try {
        return Intl.getCanonicalLocales(locale.replaceAll("_", "-"))[0] ?? "en"
    } catch {
        return "en"
    }
}

export const createFormatter = (locale: string): DateFormatter => {
    const make = (options: Intl.DateTimeFormatOptions) => {
        const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })
        return (day: number) => format.format(dayToDate(day))
    }
    const short = make({ month: "numeric", day: "numeric" })
    const month = make({ month: "short" })
    const tiers = {
        year: make({ year: "numeric" }),
        month,
        yearMonth: make({ year: "numeric", month: "long" }),
    }
    return {
        short,
        month,
        full: make({ year: "numeric", month: "short", day: "numeric", weekday: "short" }),
        weekday: make({ weekday: "narrow" }),
        // ja の day は「1日」になるので、数字だけを取り出す。
        date: (day) => String(dayToDate(day).getUTCDate()),
        range: (start, end) => (start === end ? short(start) : `${short(start)} – ${short(end)}`),
        tier: (unit, day) => tiers[unit](day),
    }
}
