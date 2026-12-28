import type { GanttScale } from "../types"
import { dayParts, monthStart, weekdayOf } from "./dates"

/** 開始日と終了日（どちらも含む）の日番号。 */
export type DayRange = { start: number; end: number }

/** 目盛りの 1 列。start から end までの日を受け持つ。 */
export type Column = DayRange & { index: number }

/** 見出しで、続いた列をまとめる区間。day は書式に使う代表の日。 */
export type HeaderGroup = { from: number; to: number; day: number }

export type HeaderTier = { unit: "year" | "month" | "yearMonth"; groups: HeaderGroup[] }

export type Timeline = DayRange & {
    scale: GanttScale
    columns: Column[]
    columnWidth: number
    width: number
    /** 列の上に重ねる見出し（外側から順）。 */
    tiers: HeaderTier[]
    /** 日（小数可）の左端の x。期間の外は、端の列の縮尺で延ばす。 */
    xOf: (day: number) => number
    /** x の位置の日（小数）。 */
    dayAt: (x: number) => number
    /** x の位置の列。外側は端の列。 */
    columnAt: (x: number) => Column
}

export type TimelineOptions = DayRange & {
    scale: GanttScale
    columnWidth: number
    weekStartsOn: number
    columnsPerWeek: 1 | 2
    columnsPerMonth: 1 | 2 | 4
}

export type Snap = "day" | "column"

/** 列の上限。誤った日付（9999 年など）でブラウザが固まるのを防ぐ。 */
const MAX_COLUMNS = 40_000

const MONTH_SPLITS = { 1: [1], 2: [1, 15], 4: [1, 8, 15, 22] } as const

export const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value))

const buildColumns = (options: TimelineOptions): Column[] => {
    const { scale, start, end, weekStartsOn, columnsPerWeek, columnsPerMonth } = options
    const columns: Column[] = []
    const add = (from: number, to: number) =>
        columns.push({ index: columns.length, start: from, end: to })
    const more = (day: number) => day <= end && columns.length < MAX_COLUMNS

    if (scale === "month") {
        const splits = MONTH_SPLITS[columnsPerMonth]
        for (let first = monthStart(start); more(first); first = monthStart(first, 1)) {
            const last = monthStart(first, 1) - 1
            splits.forEach((date, i) => {
                const next = splits[i + 1]
                add(first + date - 1, next === undefined ? last : first + next - 2)
            })
        }
        return columns
    }
    if (scale === "week") {
        const first = start - ((weekdayOf(start) - weekStartsOn + 7) % 7)
        for (let day = first; more(day); day += 7) {
            if (columnsPerWeek === 2) add(day, day + 2)
            add(columnsPerWeek === 2 ? day + 3 : day, day + 6)
        }
        return columns
    }
    for (let day = start; more(day); day++) add(day, day)
    return columns
}

const groupBy = (columns: Column[], unit: "year" | "month"): HeaderGroup[] => {
    const groups: HeaderGroup[] = []
    let lastKey = NaN
    for (const { index, start } of columns) {
        const { year, month } = dayParts(start)
        const key = unit === "year" ? year : year * 12 + month
        const last = groups[groups.length - 1]
        if (last && key === lastKey) last.to = index
        else groups.push({ from: index, to: index, day: start })
        lastKey = key
    }
    return groups
}

const buildTiers = (columns: Column[], { scale, columnsPerMonth }: TimelineOptions) => {
    const tier = (unit: HeaderTier["unit"]): HeaderTier => ({
        unit,
        groups: groupBy(columns, unit === "year" ? "year" : "month"),
    })
    if (scale !== "month") return [tier("yearMonth")]
    // 1 か月が 1 列なら、列そのものが月の見出しになる。
    return columnsPerMonth === 1 ? [tier("year")] : [tier("year"), tier("month")]
}

export const buildTimeline = (options: TimelineOptions): Timeline => {
    const { scale, columnWidth } = options
    const columns = buildColumns({ ...options, end: Math.max(options.start, options.end) })
    const last = columns.length - 1
    const start = (columns[0] as Column).start
    const column = (index: number) => columns[clamp(index, 0, last)] as Column

    const columnOf = (day: number): Column => {
        if (scale === "day") return column(Math.floor(day - start))
        // 列ごとに日数が違うことがあるので、二分探索する。
        let low = 0
        let high = last
        while (low < high) {
            const middle = (low + high + 1) >> 1
            if (column(middle).start <= day) low = middle
            else high = middle - 1
        }
        return column(low)
    }
    const columnAt = (x: number) => column(Math.floor(x / columnWidth))
    const daysIn = (c: Column) => c.end - c.start + 1

    return {
        scale,
        start,
        end: column(last).end,
        columns,
        columnWidth,
        width: columns.length * columnWidth,
        tiers: buildTiers(columns, options),
        xOf: (day) => {
            const c = columnOf(day)
            return (c.index + (day - c.start) / daysIn(c)) * columnWidth
        },
        dayAt: (x) => {
            const c = columnAt(x)
            return c.start + (x / columnWidth - c.index) * daysIn(c)
        },
        columnAt,
    }
}

// ---------------------------------------------------------------------------
// ドラッグした距離から、新しい期間を求める
// ---------------------------------------------------------------------------

/** x に最も近い列の境目（0〜列の数）。 */
const nearestEdge = ({ columns, columnWidth }: Timeline, x: number): number =>
    clamp(Math.round(x / columnWidth), 0, columns.length)

/** x に最も近い、開始日になれる日。 */
const startNear = (timeline: Timeline, x: number, snap: Snap): number =>
    snap === "day"
        ? Math.round(timeline.dayAt(x))
        : timeline.columnAt(nearestEdge(timeline, x) * timeline.columnWidth).start

/** x に最も近い、終了日になれる日。 */
const endNear = (timeline: Timeline, x: number, snap: Snap): number => {
    if (snap === "day") return Math.round(timeline.dayAt(x)) - 1
    return timeline.columns[nearestEdge(timeline, x) - 1]?.end ?? timeline.start
}

/** 期間を dx だけ動かす。日数は変えず、表示する期間からはみ出さない。 */
export const moveRange = (
    timeline: Timeline,
    range: DayRange,
    dx: number,
    snap: Snap,
): DayRange => {
    if (dx === 0) return range
    const delta = startNear(timeline, timeline.xOf(range.start) + dx, snap) - range.start
    // もともと外にはみ出しているバーは、いまの位置までは許す。急に中へ飛ばないようにするため。
    const min = Math.min(0, timeline.start - range.start)
    const max = Math.max(0, timeline.end - range.end)
    const shift = clamp(delta, min, max)
    return { start: range.start + shift, end: range.end + shift }
}

/** 期間の片側を dx だけ動かす。1 日より短くならない。 */
export const resizeRange = (
    timeline: Timeline,
    range: DayRange,
    side: "start" | "end",
    dx: number,
    snap: Snap,
): DayRange => {
    if (dx === 0) return range
    if (side === "start") {
        const day = startNear(timeline, timeline.xOf(range.start) + dx, snap)
        return {
            start: clamp(day, Math.min(range.start, timeline.start), range.end),
            end: range.end,
        }
    }
    const day = endNear(timeline, timeline.xOf(range.end + 1) + dx, snap)
    return { start: range.start, end: clamp(day, range.start, Math.max(range.end, timeline.end)) }
}
