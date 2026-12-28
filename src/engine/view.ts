import { resolveLabels } from "../labels"
import { indexBars, readRange, taskRanges, type BarIndex, type TaskRange } from "../model/bars"
import { formatDay, monthStart, parseDay, toDateString, weekdayOf } from "../model/dates"
import { createFormatter, type DateFormatter } from "../model/format"
import { layoutRows, type RowLayout } from "../model/layout"
import { DEFAULT_LINK_TYPES } from "../model/links"
import { buildTimeline, type DayRange, type Snap, type Timeline } from "../model/timeline"
import { buildTree, visibleNodes, type TaskNode, type TaskTree } from "../model/tree"
import type {
    ColumnContext,
    GanttBar,
    GanttData,
    GanttFeatureName,
    GanttFeatureTarget,
    GanttGuide,
    GanttHoliday,
    GanttLabels,
    GanttLinkType,
    GanttOptions,
    GanttScale,
    GanttTask,
} from "../types"
import { resolveColumns, type ResolvedColumn } from "./columns"
import { memoLast } from "./memo"
import type { EngineState, OwnValues } from "./state"

/** 色を付ける日の種類。 */
export type DayKind = "holiday" | "saturday" | "weekend"

/** 設定と状態から求めた、画面を描くための値。書き換えない。 */
export type GanttView = OwnValues & {
    options: GanttOptions
    state: EngineState
    tree: TaskTree
    /** 日付の読めるバーだけ。 */
    bars: BarIndex
    ranges: ReadonlyMap<string, TaskRange>
    guides: ReadonlyMap<string, GanttGuide[]>
    timeline: Timeline
    layout: RowLayout
    collapsed: ReadonlySet<string>
    columns: ResolvedColumn[]
    labels: GanttLabels
    format: DateFormatter
    today: number
    snap: Snap
    linkTypes: GanttLinkType[]
    canUndo: boolean
    canRedo: boolean
    /** その操作を許しているか。 */
    can: (feature: GanttFeatureName, target?: GanttFeatureTarget) => boolean
    dayKind: (day: number) => DayKind | undefined
    holidayName: (day: number) => string | undefined
    barLabel: (bar: GanttBar) => string
    columnContext: (node: TaskNode) => ColumnContext
}

const COLUMN_WIDTH: Record<GanttScale, number> = { day: 28, week: 44, month: 40 }

/** readOnly の行・バーでも許す操作。どれも、その行やバー自身を変えない。 */
const HARMLESS: ReadonlySet<GanttFeatureName> = new Set([
    "taskAdd",
    "taskDuplicate",
    "barCopy",
    "linkCreate",
    "linkDelete",
])

const createCan =
    ({ readOnly, features = {} }: GanttOptions): GanttView["can"] =>
    (feature, target = {}) => {
        if (readOnly) return false
        const { task, bar } = target
        if ((task?.readOnly || bar?.readOnly) && !HARMLESS.has(feature)) return false
        const rule = features[feature] ?? feature !== "barMoveRow"
        return typeof rule === "function" ? rule(target) : rule
    }

/** データが占める期間。何も無ければ null。 */
const dataRange = (
    bars: BarIndex,
    events: GanttData["events"] = [],
    guides: GanttGuide[],
): DayRange | null => {
    let start = Infinity
    let end = -Infinity
    const cover = (range: DayRange | null) => {
        if (!range) return
        start = Math.min(start, range.start)
        end = Math.max(end, range.end)
    }
    for (const placed of bars.byId.values()) cover(placed)
    for (const { date } of events) cover(readRange({ start: date }))
    for (const guide of guides) cover(readRange(guide))
    return start <= end ? { start, end } : null
}

const groupGuides = (guides: GanttGuide[]): Map<string, GanttGuide[]> => {
    const groups = new Map<string, GanttGuide[]>()
    for (const guide of guides) {
        groups.set(guide.taskId, [...(groups.get(guide.taskId) ?? []), guide])
    }
    return groups
}

const holidayNames = (holidays: GanttHoliday[]): Map<number, string | undefined> => {
    const names = new Map<number, string | undefined>()
    for (const item of holidays) {
        const { date, name } = typeof item === "string" ? { date: item, name: undefined } : item
        const day = parseDay(date)
        if (day !== null) names.set(day, name)
    }
    return names
}

const NONE: never[] = []
const WEEKEND = [0, 6]

/**
 * 設定と状態から view を作る関数を作る。
 * 途中の計算を覚えておき、もとになる値が変わったところだけを計算し直す。
 */
export const createViewBuilder = () => {
    const makeTree = memoLast(buildTree)
    const makeBars = memoLast(indexBars)
    const makeRanges = memoLast(taskRanges)
    const makeExtent = memoLast(dataRange)
    const makeGuides = memoLast(groupGuides)
    const makeHolidays = memoLast(holidayNames)
    const makeCollapsed = memoLast((ids: string[]) => new Set(ids))
    const makeVisible = memoLast(visibleNodes)
    const makeLabels = memoLast(resolveLabels)
    const makeFormat = memoLast(createFormatter)
    const makeColumns = memoLast(resolveColumns)
    const makeLayout = memoLast(
        (nodes: TaskNode[], index: BarIndex | null, rowHeight: number, barHeight: number) =>
            layoutRows(nodes, index, { rowHeight, barHeight }),
    )
    const makeTimeline = memoLast(
        (
            scale: GanttScale,
            start: number,
            end: number,
            columnWidth: number,
            weekStartsOn: number,
            columnsPerWeek: 1 | 2,
            columnsPerMonth: 1 | 2 | 4,
        ) =>
            buildTimeline({
                scale,
                start,
                end,
                columnWidth,
                weekStartsOn,
                columnsPerWeek,
                columnsPerMonth,
            }),
    )

    return (options: GanttOptions, state: EngineState): GanttView => {
        const data = options.data ?? state.data
        const scale = options.scale ?? state.scale
        const showBars = options.showBars ?? state.showBars
        const collapsedIds = options.collapsedIds ?? state.collapsedIds
        const locale = options.locale ?? "en"
        const guides = options.guides ?? NONE

        const tree = makeTree(data.tasks)
        const bars = makeBars(data.bars)
        const ranges = makeRanges(tree, bars)
        const collapsed = makeCollapsed(collapsedIds)
        const labels = makeLabels(locale, options.labels)
        const format = makeFormat(locale)
        const today = parseDay(options.today) ?? (parseDay(toDateString(new Date())) as number)

        // 期間を渡されなければ、データの前後を月の区切りまで広げる。
        // バーを後ろへ延ばせるよう、終わりには 1 か月の余裕を持たせる。
        const extent = makeExtent(bars, data.events, guides)
        const start = parseDay(options.startDate) ?? monthStart(extent?.start ?? today)
        const end =
            parseDay(options.endDate) ?? monthStart(Math.max(start, extent?.end ?? today), 2) - 1

        const { columnWidth } = options
        const width = typeof columnWidth === "object" ? columnWidth[scale] : columnWidth
        const timeline = makeTimeline(
            scale,
            start,
            end,
            width ?? COLUMN_WIDTH[scale],
            options.weekStartsOn ?? 1,
            options.columnsPerWeek ?? 1,
            options.columnsPerMonth ?? 4,
        )

        const holidays = makeHolidays(options.holidays ?? NONE)
        const weekend = options.weekend ?? WEEKEND

        // 消えたものを選んだままにしない。
        const requested = options.selection === undefined ? state.selection : options.selection
        const exists = {
            task: (id: string) => tree.byId.has(id),
            bar: (id: string) => bars.byId.has(id),
            link: (id: string) => data.links?.some((link) => link.id === id) ?? false,
        }
        const selection = requested && exists[requested.type](requested.id) ? requested : null

        const can = createCan(options)
        const { entries, canRedo } = state.history
        const position = entries.lastIndexOf(data)

        return {
            options,
            state,
            data,
            scale,
            mode: options.mode ?? state.mode,
            showBars,
            collapsedIds,
            selection,
            tree,
            bars,
            ranges,
            guides: makeGuides(guides),
            timeline,
            layout: makeLayout(
                makeVisible(tree, collapsed),
                showBars ? bars : null,
                options.rowHeight ?? 36,
                options.barHeight ?? 20,
            ),
            collapsed,
            columns: makeColumns(options.columns, labels, format),
            labels,
            format,
            today,
            snap: options.snap ?? "day",
            linkTypes: options.linkTypes ?? DEFAULT_LINK_TYPES,
            canUndo: position > 0 && can("undo"),
            canRedo: canRedo && position >= 0 && position < entries.length - 1 && can("undo"),
            can,
            dayKind: (day) => {
                if (holidays.has(day)) return "holiday"
                const weekday = weekdayOf(day)
                if (!weekend.includes(weekday)) return undefined
                return weekday === 6 ? "saturday" : weekday === 0 ? "holiday" : "weekend"
            },
            holidayName: (day) => holidays.get(day),
            barLabel: (bar) => {
                const task = tree.byId.get(bar.taskId)?.task
                if (options.barLabel && task) return options.barLabel(bar, task)
                if (bar.label !== undefined) return bar.label
                const placed = bars.byId.get(bar.id)
                // 印は小さいので、日付は出さない。
                return !placed || bar.milestone ? "" : format.range(placed.start, placed.end)
            },
            columnContext: ({ task, depth, childIds }) => {
                const range = ranges.get(task.id)
                return {
                    task,
                    depth,
                    hasChildren: childIds.length > 0,
                    bars: bars.byTask.get(task.id)?.bars.map(({ bar }) => bar) ?? [],
                    start: range ? formatDay(range.start) : null,
                    end: range ? formatDay(range.end) : null,
                }
            },
        }
    }
}

export const taskOf = (view: GanttView, id: string | undefined): GanttTask | undefined =>
    id === undefined ? undefined : view.tree.byId.get(id)?.task

/** バーの説明。読み上げと吹き出しに使う。 */
export const describeBar = (view: GanttView, bar: GanttBar): string => {
    const placed = view.bars.byId.get(bar.id)
    const { format, labels } = view
    const dates =
        placed &&
        (placed.start === placed.end
            ? format.full(placed.start)
            : `${format.full(placed.start)} – ${format.full(placed.end)}`)
    const progress =
        bar.progress === undefined ? undefined : `${labels.columnProgress} ${bar.progress}%`
    const parts = [taskOf(view, bar.taskId)?.name, bar.label, dates, progress, bar.note]
    return parts.filter(Boolean).join(", ")
}
