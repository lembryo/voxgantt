import type { DateString } from "../types"

/**
 * 日付の計算。中では「1970-01-01 からの日数」の整数（日番号）だけを使う。
 * 時刻や時差、夏時間によるずれが入り込まない。
 */

const MS_PER_DAY = 86_400_000
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const dayOf = (year: number, month: number, date: number): number =>
    Math.floor(Date.UTC(year, month, date) / MS_PER_DAY)

export const dayToDate = (day: number): Date => new Date(day * MS_PER_DAY)

export const formatDay = (day: number): DateString => dayToDate(day).toISOString().slice(0, 10)

/** "YYYY-MM-DD" を日番号にする。形の違う文字列や、存在しない日付、西暦 100 年より前は null。 */
export const parseDay = (value: unknown): number | null => {
    const match = typeof value === "string" ? PATTERN.exec(value) : null
    if (!match) return null
    const day = dayOf(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return formatDay(day) === value ? day : null
}

/** 曜日（0 = 日曜）。 */
export const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7

export const dayParts = (day: number): { year: number; month: number; date: number } => {
    const date = dayToDate(day)
    return { year: date.getUTCFullYear(), month: date.getUTCMonth(), date: date.getUTCDate() }
}

/** その月の 1 日。offset で前後の月。 */
export const monthStart = (day: number, offset = 0): number => {
    const { year, month } = dayParts(day)
    return dayOf(year, month + offset, 1)
}

/** Date を、利用者の時刻帯での日付文字列にする。 */
export const toDateString = (date: Date): DateString =>
    formatDay(dayOf(date.getFullYear(), date.getMonth(), date.getDate()))

const requireDay = (value: DateString): number => {
    const day = parseDay(value)
    if (day === null) throw new RangeError(`Invalid date: ${JSON.stringify(value)}`)
    return day
}

/** 日付に日数を足す。 */
export const addDays = (date: DateString, days: number): DateString =>
    formatDay(requireDay(date) + days)

/** 開始日と終了日を含めた日数。 */
export const countDays = (start: DateString, end: DateString): number =>
    requireDay(end) - requireDay(start) + 1

/**
 * end で終わる days 日間の開始日（end を 1 日目と数える）。
 * isDayOff を渡すと、休みの日は数えない。見積もりの日数から目安の枠を作るときに使う。
 */
export const startFromDuration = (
    end: DateString,
    days: number,
    isDayOff: (date: DateString) => boolean = () => false,
): DateString => {
    const count = Math.max(1, Math.ceil(days))
    // すべてが休みでも止まるよう、さかのぼる範囲に上限を置く。
    const limit = count * 7 + 3660
    let day = requireDay(end)
    let rest = count
    for (let steps = 0; steps < limit; steps++) {
        if (!isDayOff(formatDay(day))) rest--
        if (rest === 0) break
        day--
    }
    return formatDay(day)
}
