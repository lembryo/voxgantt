import type { DateString } from "../types"

/**
 * 日付の計算。内部では「1970-01-01 からの日数」の整数だけを使う。
 * Date の時刻や時差、夏時間によるずれが入り込まない。
 */

const MS_PER_DAY = 86_400_000
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** "YYYY-MM-DD" を日番号にする。形式違いや存在しない日付は null。 */
export const parseDay = (value: unknown): number | null => {
    if (typeof value !== "string") return null
    const match = PATTERN.exec(value)
    if (!match) return null
    const day = Math.floor(
        Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY,
    )
    return formatDay(day) === value ? day : null
}

export const dayToUtcDate = (day: number): Date => new Date(day * MS_PER_DAY)

export const formatDay = (day: number): DateString => dayToUtcDate(day).toISOString().slice(0, 10)

/** 曜日（0 = 日曜）。 */
export const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7

export const dayParts = (day: number): { year: number; month: number; date: number } => {
    const d = dayToUtcDate(day)
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate() }
}

/** その月の 1 日の日番号。offset で前後の月。 */
export const monthStart = (day: number, offset = 0): number => {
    const { year, month } = dayParts(day)
    return Math.floor(Date.UTC(year, month + offset, 1) / MS_PER_DAY)
}

const pad = (n: number, width = 2): string => String(n).padStart(width, "0")

/** Date を、利用者の時刻帯での日付文字列にする。 */
export const toDateString = (date: Date): DateString =>
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const today = (): number => parseDay(toDateString(new Date())) as number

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
 * end で終わる days 日間の開始日を求める（end を 1 日目と数える）。
 * isDayOff を渡すと、休みの日は数えない。見積もり日数から目安の枠を作るときに使う。
 */
export const startFromDuration = (
    end: DateString,
    days: number,
    isDayOff?: (date: DateString) => boolean,
): DateString => {
    const count = Math.max(1, Math.ceil(days))
    let day = requireDay(end)
    if (!isDayOff) return formatDay(day - count + 1)
    let rest = count
    // すべてが休みでも止まるよう、さかのぼる範囲に上限を置く。
    for (let steps = 0; steps < count * 7 + 3660; steps++) {
        if (!isDayOff(formatDay(day))) rest--
        if (rest === 0) break
        day--
    }
    return formatDay(day)
}
