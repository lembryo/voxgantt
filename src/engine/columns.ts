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

export type ResolvedColumn = GanttColumn & { width: number }

const DEFAULT_COLUMNS: BuiltInColumnId[] = ["name", "start", "end"]

const averageProgress = ({ bars }: ColumnContext): string | null => {
    const values = bars.flatMap(({ progress }) => (progress === undefined ? [] : [progress]))
    if (values.length === 0) return null
    return `${Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)}%`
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
        },
        end: {
            id: "end",
            header: labels.columnEnd,
            width: 62,
            align: "center",
            value: ({ end }) => short(end),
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
        return { width: 90, ...base, ...own }
    })
}
