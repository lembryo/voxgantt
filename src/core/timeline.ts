import type { GanttScale } from "../types"
import { dayParts, monthStart, weekdayOf } from "./dates"

/** 目盛りの 1 列。start〜end（両端を含む）の日を受け持つ。 */
export type TimelineColumn = { index: number; start: number; end: number }

/** 見出しで複数の列をまとめる区間。 */
export type HeaderGroup = { from: number; to: number; day: number }

export type HeaderTier = { unit: "year" | "month" | "yearMonth"; groups: HeaderGroup[] }

export type Timeline = {
    scale: GanttScale
    start: number
    end: number
    columns: TimelineColumn[]
    columnWidth: number
    width: number
    /** 列の上に重ねる見出し（外側から順）。 */
    tiers: HeaderTier[]
    /** 日（小数可）の左端の x。期間の外は端の列の縮尺で延長する。 */
    dayToX: (day: number) => number
    /** x の位置の日（小数）。 */
    xToDay: (x: number) => number
    columnAt: (x: number) => TimelineColumn
}

export type TimelineOptions = {
    scale: GanttScale
    start: number
    end: number
    columnWidth: number
    weekStartsOn: number
    columnsPerMonth: 1 | 2 | 4
}

/** 列の上限。誤った日付（9999 年など）でブラウザが固まるのを防ぐ。 */
const MAX_COLUMNS = 40_000

const MONTH_SPLITS = { 1: [1], 2: [1, 15], 4: [1, 8, 15, 22] } as const

const buildColumns = (o: TimelineOptions): TimelineColumn[] => {
    const columns: TimelineColumn[] = []
    const push = (start: number, end: number) => columns.push({ index: columns.length, start, end })
    if (o.scale === "day") {
        for (let d = o.start; d <= o.end && columns.length < MAX_COLUMNS; d++) push(d, d)
    } else if (o.scale === "week") {
        const first = o.start - ((weekdayOf(o.start) - o.weekStartsOn + 7) % 7)
        for (let d = first; d <= o.end && columns.length < MAX_COLUMNS; d += 7) push(d, d + 6)
    } else {
        const splits = MONTH_SPLITS[o.columnsPerMonth]
        let first = monthStart(o.start)
        while (first <= o.end && columns.length < MAX_COLUMNS) {
            const next = monthStart(first, 1)
            splits.forEach((date, i) => {
                const following = splits[i + 1]
                push(first + date - 1, following ? first + following - 2 : next - 1)
            })
            first = next
        }
    }
    return columns
}

const groupColumns = (columns: TimelineColumn[], keyOf: (day: number) => string): HeaderGroup[] => {
    const groups: HeaderGroup[] = []
    let lastKey = ""
    for (const column of columns) {
        const key = keyOf(column.start)
        const last = groups[groups.length - 1]
        if (last && key === lastKey) last.to = column.index
        else groups.push({ from: column.index, to: column.index, day: column.start })
        lastKey = key
    }
    return groups
}

const yearKey = (day: number) => String(dayParts(day).year)
const monthKey = (day: number) => {
    const { year, month } = dayParts(day)
    return `${year}-${month}`
}

const buildTiers = (columns: TimelineColumn[], o: TimelineOptions): HeaderTier[] => {
    if (o.scale !== "month") return [{ unit: "yearMonth", groups: groupColumns(columns, monthKey) }]
    const year: HeaderTier = { unit: "year", groups: groupColumns(columns, yearKey) }
    // 1 か月 1 列のときは、列そのものが月の見出しになる。
    if (o.columnsPerMonth === 1) return [year]
    return [year, { unit: "month", groups: groupColumns(columns, monthKey) }]
}

export const buildTimeline = (options: TimelineOptions): Timeline => {
    const columns = buildColumns({ ...options, end: Math.max(options.start, options.end) })
    const first = columns[0] as TimelineColumn
    const last = columns[columns.length - 1] as TimelineColumn
    const cw = options.columnWidth
    const clampIndex = (i: number) => Math.min(columns.length - 1, Math.max(0, i))

    const columnIndexOfDay = (day: number): number => {
        if (options.scale !== "month") {
            return clampIndex(Math.floor((day - first.start) / (options.scale === "day" ? 1 : 7)))
        }
        // 月表示は列ごとに日数が違うので二分探索する。
        let low = 0
        let high = columns.length - 1
        while (low < high) {
            const mid = (low + high + 1) >> 1
            if ((columns[mid] as TimelineColumn).start <= day) low = mid
            else high = mid - 1
        }
        return low
    }

    return {
        scale: options.scale,
        start: first.start,
        end: last.end,
        columns,
        columnWidth: cw,
        width: columns.length * cw,
        tiers: buildTiers(columns, options),
        dayToX: (day) => {
            const column = columns[columnIndexOfDay(day)] as TimelineColumn
            const days = column.end - column.start + 1
            return (column.index + (day - column.start) / days) * cw
        },
        xToDay: (x) => {
            const column = columns[clampIndex(Math.floor(x / cw))] as TimelineColumn
            const days = column.end - column.start + 1
            return column.start + (x / cw - column.index) * days
        },
        columnAt: (x) => columns[clampIndex(Math.floor(x / cw))] as TimelineColumn,
    }
}

// ---------------------------------------------------------------------------
// ドラッグの計算
// ---------------------------------------------------------------------------

export type DayRange = { start: number; end: number }
export type Snap = "day" | "column"

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** x に最も近い列の境目（0〜列数）。 */
const nearestBoundary = (timeline: Timeline, x: number): number =>
    clamp(Math.round(x / timeline.columnWidth), 0, timeline.columns.length)

/** x に最も近い「開始日になれる日」。 */
const startDayAt = (timeline: Timeline, x: number, snap: Snap): number => {
    if (snap === "day") return Math.round(timeline.xToDay(x))
    const index = Math.min(timeline.columns.length - 1, nearestBoundary(timeline, x))
    return (timeline.columns[index] as TimelineColumn).start
}

/** バーを dx だけ動かした結果。長さ（日数）は変えず、表示期間からはみ出さない。 */
export const moveRange = (
    timeline: Timeline,
    range: DayRange,
    dx: number,
    snap: Snap,
): DayRange => {
    if (dx === 0) return range
    const target = startDayAt(timeline, timeline.dayToX(range.start) + dx, snap)
    // もともと期間の外にかかっているバーは、いまの位置までは許す。
    const min = Math.min(0, timeline.start - range.start)
    const max = Math.max(0, timeline.end - range.end)
    const delta = clamp(target - range.start, min, max)
    return { start: range.start + delta, end: range.end + delta }
}

/** バーの片側を dx だけ動かした結果。最短は 1 日。 */
export const resizeRange = (
    timeline: Timeline,
    range: DayRange,
    side: "start" | "end",
    dx: number,
    snap: Snap,
): DayRange => {
    if (dx === 0) return range
    if (side === "start") {
        const day = startDayAt(timeline, timeline.dayToX(range.start) + dx, snap)
        const min = Math.min(range.start, timeline.start)
        return { start: clamp(day, min, range.end), end: range.end }
    }
    const x = timeline.dayToX(range.end + 1) + dx
    const day =
        snap === "day"
            ? Math.round(timeline.xToDay(x)) - 1
            : (timeline.columns[nearestBoundary(timeline, x) - 1]?.end ?? range.start)
    const max = Math.max(range.end, timeline.end)
    return { start: range.start, end: clamp(day, range.start, max) }
}
