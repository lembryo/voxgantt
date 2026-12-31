import { resolveLabels } from "../labels"
import { indexBars, readRange, taskRanges, type BarIndex, type TaskRange } from "../model/bars"
import { formatDay, monthStart, parseDay, toDateString, weekdayOf } from "../model/dates"
import { createFormatter, resolveLocale, type DateFormatter } from "../model/format"
import { layoutRows, type RowLayout } from "../model/layout"
import { DEFAULT_LINK_TYPES } from "../model/links"
import { sameData } from "../model/operations"
import { buildTimeline, type DayRange, type Snap, type Timeline } from "../model/timeline"
import { ancestorIds, buildTree, visibleNodes, type TaskNode, type TaskTree } from "../model/tree"
import type {
    ColumnContext,
    GanttBar,
    GanttData,
    GanttFeatureName,
    GanttFeatureTarget,
    GanttGuide,
    GanttHoliday,
    GanttLabels,
    GanttLink,
    GanttLinkType,
    GanttOptions,
    GanttScale,
    GanttSelection,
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
    /** 使える形に直した言語名。 */
    locale: string
    labels: GanttLabels
    format: DateFormatter
    today: number
    snap: Snap
    linkTypes: GanttLinkType[]
    canUndo: boolean
    canRedo: boolean
    /** 自動で決めた期間の、最初のデータの日。データが無いか、開始日を渡されたら null。 */
    firstDay: number | null
    /** その操作を、対象によっては許すか。全体で止めているときは false。 */
    offers: (feature: GanttFeatureName) => boolean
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

/** 選んでいるものが見えないときは、見えている行に読み替える。見えないものを消させないため。 */
const visibleSelection = (
    requested: GanttSelection,
    data: GanttData,
    { tree, bars, layout, showBars }: Pick<GanttView, "tree" | "bars" | "layout" | "showBars">,
): GanttSelection => {
    if (!requested) return null
    const { type, id } = requested
    if (type === "link") {
        const link = data.links?.find((item) => item.id === id)
        const shown = (barId: string) => {
            const placed = bars.byId.get(barId)
            return placed !== undefined && layout.find(placed.bar.taskId) !== undefined
        }
        return link && showBars && shown(link.from) && shown(link.to) ? requested : null
    }
    const taskId = type === "bar" ? bars.byId.get(id)?.bar.taskId : id
    if (taskId === undefined || !tree.byId.has(taskId)) return null
    if (layout.find(taskId) && (type === "task" || showBars)) return requested
    const row = [taskId, ...ancestorIds(tree, taskId)].find((rowId) => layout.find(rowId))
    return row === undefined ? null : { type: "task", id: row }
}

/** データが占める期間。何も無ければ null。limit を渡すと、そこからはみ出すデータは数えない。 */
const dataRange = (
    bars: BarIndex,
    events: GanttData["events"] = [],
    guides: GanttGuide[],
    limit: DayRange = { start: -Infinity, end: Infinity },
): DayRange | null => {
    let start = Infinity
    let end = -Infinity
    const cover = (range: DayRange | null) => {
        if (!range || range.start < limit.start || range.end > limit.end) return
        start = Math.min(start, range.start)
        end = Math.max(end, range.end)
    }
    for (const placed of bars.byId.values()) cover(placed)
    for (const { date } of events) cover(readRange({ start: date }))
    for (const guide of guides) cover(readRange(guide))
    return start <= end ? { start, end } : null
}

/** 自動で決める期間の長さの上限（日数）。 */
const MAX_AUTO_DAYS = 36_500

/**
 * 自動で決める期間のもと。
 * 長すぎるときは年の打ち間違いとみなし、今日から前後 50 年に収まるデータだけで決める。
 * 1 件の誤りで、ほかのデータが見えなくなるのを防ぐため。
 */
const autoRange = (
    bars: BarIndex,
    events: GanttData["events"],
    guides: GanttGuide[],
    today: number,
): DayRange | null => {
    const all = dataRange(bars, events, guides)
    if (!all || all.end - all.start <= MAX_AUTO_DAYS) return all
    const half = MAX_AUTO_DAYS / 2
    return dataRange(bars, events, guides, { start: today - half, end: today + half }) ?? all
}

const groupGuides = (guides: GanttGuide[]): Map<string, GanttGuide[]> => {
    const groups = new Map<string, GanttGuide[]>()
    for (const guide of guides) {
        const group = groups.get(guide.taskId)
        if (group) group.push(guide)
        else groups.set(guide.taskId, [guide])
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
    const makeExtent = memoLast(autoRange)
    const makeGuides = memoLast(groupGuides)
    const makeHolidays = memoLast(holidayNames)
    const makeCollapsed = memoLast((ids: string[]) => new Set(ids))
    const makeVisible = memoLast(visibleNodes)
    const makeLocale = memoLast(resolveLocale)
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
        const locale = makeLocale(options.locale)
        const guides = options.guides ?? NONE

        const tree = makeTree(data.tasks)
        const bars = makeBars(data.bars)
        const ranges = makeRanges(tree, bars)
        const collapsed = makeCollapsed(collapsedIds)
        const labels = makeLabels(locale, options.labels)
        const format = makeFormat(locale)
        const today = parseDay(options.today) ?? (parseDay(toDateString(new Date())) as number)

        // 期間を渡されなければ、データの前後を月の区切りまで広げ、さらに 1 か月の余裕を持たせる。
        // 端のバーも、ドラッグで外側へ動かせるようにするため。
        const extent = makeExtent(bars, data.events, guides, today)
        const start = parseDay(options.startDate) ?? monthStart(extent?.start ?? today, -1)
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

        const layout = makeLayout(
            makeVisible(tree, collapsed),
            showBars ? bars : null,
            options.rowHeight ?? 36,
            options.barHeight ?? 20,
        )
        const requested = options.selection === undefined ? state.selection : options.selection
        const selection = visibleSelection(requested, data, { tree, bars, layout, showBars })

        const can = createCan(options)
        const { entries, canRedo } = state.history
        const position = entries.findLastIndex((entry) => sameData(entry, data))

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
            layout,
            collapsed,
            columns: makeColumns(options.columns, labels, format),
            locale,
            labels,
            format,
            today,
            snap: options.snap ?? "day",
            linkTypes: options.linkTypes ?? DEFAULT_LINK_TYPES,
            canUndo: position > 0 && can("undo"),
            canRedo: canRedo && position >= 0 && position < entries.length - 1 && can("undo"),
            firstDay: parseDay(options.startDate) === null ? (extent?.start ?? null) : null,
            offers: (feature) =>
                !options.readOnly &&
                (options.features?.[feature] ?? feature !== "barMoveRow") !== false,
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

/** 矢印の操作を許すか決めるときの対象。出発側のバーと、その行を付ける。 */
export const linkTarget = (view: GanttView, link: GanttLink): GanttFeatureTarget => {
    const bar = view.bars.byId.get(link.from)?.bar
    return { link, bar, task: taskOf(view, bar?.taskId) }
}

/** その行やバーだけを編集禁止にしているか。全体が閲覧だけのときは、印を付けるまでもないので false。 */
export const isLocked = (view: GanttView, task?: GanttTask, bar?: GanttBar): boolean =>
    !view.options.readOnly && Boolean(task?.readOnly || bar?.readOnly)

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
    const task = taskOf(view, bar.taskId)
    const locked = isLocked(view, task, bar) && labels.locked
    const parts = [task?.name, bar.label, dates, progress, bar.note, locked]
    return parts.filter(Boolean).join(", ")
}
