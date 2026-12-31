import { fill } from "../labels"
import { countDays, parseDay } from "../model/dates"
import type { DateFormatter } from "../model/format"
import type {
    BuiltInColumnId,
    ColumnContext,
    GanttColumn,
    GanttLabels,
    GanttOptions,
} from "../types"

export type ResolvedColumn = GanttColumn & {
    width: number
    /** 吹き出しの文字。無ければ、表示する値を使う。 */
    title?: (ctx: ColumnContext) => string | undefined
}

const DEFAULT_COLUMNS: BuiltInColumnId[] = ["name", "start", "end"]

const averageProgress = ({ bars }: ColumnContext): string | null => {
    const values = bars.flatMap(({ progress }) => (progress === undefined ? [] : [progress]))
    if (values.length === 0) return null
    return `${Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)}%`
}

/** 表を狭めても、最初の列（名前）に残す幅(px)。 */
const MIN_FIRST_WIDTH = 140

export const firstColumnWidth = ({ width }: ResolvedColumn): number =>
    Math.min(MIN_FIRST_WIDTH, width)

/**
 * 表の幅に収まる列。右の列から隠す。
 * 途中で切ると、「1/13」が「1/1」に見えるような読み違いが起きるため。
 */
export const fitColumns = (columns: ResolvedColumn[], tableWidth: number): ResolvedColumn[] => {
    let used = 0
    const count = columns.findIndex((column, i) => {
        used += i === 0 ? firstColumnWidth(column) : column.width
        return i > 0 && used > tableWidth
    })
    return count < 0 ? columns : columns.slice(0, count)
}

export const resolveColumns = (
    columns: GanttOptions["columns"] = DEFAULT_COLUMNS,
    labels: GanttLabels,
    format: DateFormatter,
): ResolvedColumn[] => {
    const short = (date: string | null) => {
        const day = parseDay(date)
        return day === null ? null : format.short(day)
    }
    // 表には月と日しか出ないので、年は吹き出しで示す。
    const full = (date: string | null) => {
        const day = parseDay(date)
        return day === null ? undefined : format.full(day)
    }
    const builtIn: Record<BuiltInColumnId, ResolvedColumn> = {
        name: {
            id: "name",
            header: labels.columnName,
            width: 220,
            value: ({ task }) => task.name,
            parse: (text) => (text.trim() ? { name: text.trim() } : labels.errorRequired),
        },
        start: {
            id: "start",
            header: labels.columnStart,
            width: 62,
            align: "center",
            value: ({ start }) => short(start),
            title: ({ start }) => full(start),
        },
        end: {
            id: "end",
            header: labels.columnEnd,
            width: 62,
            align: "center",
            value: ({ end }) => short(end),
            title: ({ end }) => full(end),
        },
        duration: {
            id: "duration",
            header: labels.columnDuration,
            width: 62,
            align: "right",
            value: ({ start, end }) => {
                if (!start || !end) return null
                const count = countDays(start, end)
                return count === 1 ? labels.oneDay : fill(labels.days, { count })
            },
        },
        progress: {
            id: "progress",
            header: labels.columnProgress,
            width: 62,
            align: "right",
            value: averageProgress,
        },
    }
    return columns.map((column) => {
        const own = typeof column === "string" ? { id: column } : column
        const base = Object.hasOwn(builtIn, own.id) ? builtIn[own.id as BuiltInColumnId] : null
        return { width: 90, ...base, ...(own.value && { title: undefined }), ...own }
    })
}
