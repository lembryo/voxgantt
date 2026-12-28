import { dayToUtcDate } from "./dates"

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
    /** 2026年 / 2026 */
    year: (day: number) => string
    /** 2026年5月 / May 2026 */
    yearMonth: (day: number) => string
    /** 5/1 – 5/10（1 日だけなら 5/1） */
    range: (start: number, end: number) => string
}

export const createFormatter = (locale: string): DateFormatter => {
    const make = (options: Intl.DateTimeFormatOptions) => {
        const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })
        return (day: number) => format.format(dayToUtcDate(day))
    }
    const short = make({ month: "numeric", day: "numeric" })
    return {
        short,
        full: make({ year: "numeric", month: "short", day: "numeric", weekday: "short" }),
        weekday: make({ weekday: "narrow" }),
        date: (day) => String(dayToUtcDate(day).getUTCDate()),
        month: make({ month: "short" }),
        year: make({ year: "numeric" }),
        yearMonth: make({ year: "numeric", month: "long" }),
        range: (start, end) => (start === end ? short(start) : `${short(start)} – ${short(end)}`),
    }
}
