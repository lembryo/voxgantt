import { countDays, formatDay, parseDay } from "../core/dates"
import type { DateFormatter } from "../core/format"
import type { TaskNode } from "../core/tree"
import { fill } from "../labels"
import type { BuiltInColumnId, ColumnContext, GanttColumn, GanttLabels } from "../types"
import type { GanttState, ResolvedColumn } from "./types"

const DEFAULT_COLUMNS: BuiltInColumnId[] = ["name", "start", "end"]

export const columnContext = (
    { bars, ranges }: Pick<GanttState, "bars" | "ranges">,
    node: TaskNode,
): ColumnContext => {
    const range = ranges.get(node.task.id)
    return {
        task: node.task,
        depth: node.depth,
        bars: (bars.byTask.get(node.task.id) ?? []).map((placed) => placed.bar),
        start: range ? formatDay(range.start) : null,
        end: range ? formatDay(range.end) : null,
        hasChildren: node.childIds.length > 0,
    }
}

/** 行のバーの進捗を、日数の重みで平均する。 */
const averageProgress = ({ bars }: ColumnContext): string | null => {
    let days = 0
    let done = 0
    for (const bar of bars) {
        if (bar.progress === undefined || bar.milestone) continue
        const length = Math.abs(countDays(bar.start, bar.end) - 1) + 1
        days += length
        done += length * bar.progress
    }
    return days > 0 ? `${Math.round(done / days)}%` : null
}

export const resolveColumns = (
    columns: (BuiltInColumnId | GanttColumn)[] = DEFAULT_COLUMNS,
    labels: GanttLabels,
    format: DateFormatter,
): ResolvedColumn[] => {
    const date = (value: string | null) => (value ? format.short(parseDay(value) as number) : null)
    const builtIn: Record<BuiltInColumnId, ResolvedColumn> = {
        name: {
            id: "name",
            header: labels.columnName,
            width: 220,
            align: "left",
            value: ({ task }) => task.name,
            parse: (text) => (text.trim() ? { name: text.trim() } : labels.errorRequired),
        },
        start: {
            id: "start",
            header: labels.columnStart,
            width: 60,
            align: "center",
            value: ({ start }) => date(start),
        },
        end: {
            id: "end",
            header: labels.columnEnd,
            width: 60,
            align: "center",
            value: ({ end }) => date(end),
        },
        duration: {
            id: "duration",
            header: labels.columnDuration,
            width: 60,
            align: "right",
            value: ({ start, end }) => (start && end ? countDays(start, end) : null),
        },
        progress: {
            id: "progress",
            header: labels.columnProgress,
            width: 68,
            align: "right",
            value: averageProgress,
        },
    }
    return columns.map((column) => {
        if (typeof column === "string") return builtIn[column]
        const base: ResolvedColumn = Object.hasOwn(builtIn, column.id)
            ? builtIn[column.id as BuiltInColumnId]
            : { id: column.id, header: column.id, width: 80, align: "left", value: () => null }
        const defined = Object.entries(column).filter(([, value]) => value !== undefined)
        return { ...base, ...Object.fromEntries(defined) }
    })
}

export const formatDayCount = (labels: GanttLabels, count: number): string =>
    count === 1 ? labels.daysOne : fill(labels.days, { count })
