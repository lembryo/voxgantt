import { useMemo, useState } from "react"
import { BarEditor } from "../components/organisms/BarEditor"
import { EventEditor } from "../components/organisms/EventEditor"
import { BarContent } from "../components/molecules/BarContent"
import { indexBars, taskRanges } from "../core/bars"
import { monthStart, parseDay, today as currentDay } from "../core/dates"
import { createFormatter } from "../core/format"
import { buildTimeline } from "../core/timeline"
import { buildTree, visibleNodes } from "../core/tree"
import { useControlled, useLatest } from "../hooks/useControlled"
import { useHistory } from "../hooks/useHistory"
import { resolveLabels } from "../labels"
import type {
    GanttBar,
    GanttData,
    GanttFeatures,
    GanttGuide,
    GanttHoliday,
    GanttLinkType,
    GanttMode,
    GanttScale,
    GanttSelection,
    VoxGanttProps,
} from "../types"
import { createActions, type GanttActions } from "./actions"
import { resolveColumns } from "./columns"
import type { DialogState, EditingCell, GanttSetters, GanttState, MenuState, Reveal } from "./types"

const EMPTY_DATA: GanttData = { tasks: [], bars: [] }

const DEFAULT_FEATURES: GanttFeatures = {
    taskAdd: true,
    taskEdit: true,
    taskMove: true,
    taskDuplicate: true,
    taskDelete: true,
    barCreate: true,
    barEdit: true,
    barMove: true,
    barMoveRow: false,
    barResize: true,
    barCopy: true,
    barDelete: true,
    linkCreate: true,
    linkDelete: true,
    eventEdit: true,
    undo: true,
}

const DEFAULT_LINK_TYPES: GanttLinkType[] = [
    "finish-to-start",
    "start-to-start",
    "finish-to-finish",
]

const DEFAULT_COLUMN_WIDTH: Record<GanttScale, number> = { day: 30, week: 56, month: 40 }

const NO_IDS: string[] = []
const WEEKEND = [0, 6]

/** 期間が指定されていないとき、データの前後に余白を付けて決める。 */
const autoPeriod = (
    bars: GanttBar[],
    guides: GanttGuide[] | undefined,
    today: number,
): { start: number; end: number } => {
    let min = Infinity
    let max = -Infinity
    for (const item of [...bars, ...(guides ?? [])]) {
        for (const value of [item.start, item.end]) {
            const day = parseDay(value)
            if (day === null) continue
            min = Math.min(min, day)
            max = Math.max(max, day)
        }
    }
    if (min > max) min = max = today
    return { start: monthStart(min - 7), end: monthStart(max + 30, 1) - 1 }
}

const holidayMap = (holidays: GanttHoliday[] = []): Map<number, string> => {
    const map = new Map<number, string>()
    for (const holiday of holidays) {
        const { date, name = "" } = typeof holiday === "string" ? { date: holiday } : holiday
        const day = parseDay(date)
        if (day !== null) map.set(day, name)
    }
    return map
}

export type Gantt = GanttState & { actions: GanttActions } & Pick<
        GanttSetters,
        "setScale" | "setMode" | "setShowBars" | "setEditing" | "setFullscreen" | "setNotice"
    >

/** props から、画面を描くための状態と操作を組み立てる。 */
export const useGantt = (props: VoxGanttProps): { gantt: Gantt; getState: () => GanttState } => {
    const [data, setData] = useControlled(props.data, props.defaultData ?? EMPTY_DATA)
    const [scale, setScale] = useControlled(
        props.scale,
        props.defaultScale ?? "day",
        props.onScaleChange,
    )
    const [mode, setMode] = useControlled<GanttMode>(
        props.mode,
        props.defaultMode ?? "select",
        props.onModeChange,
    )
    const [showBars, setShowBars] = useControlled(
        props.showBars,
        props.defaultShowBars ?? true,
        props.onShowBarsChange,
    )
    const [collapsedIds, setCollapsed] = useControlled(
        props.collapsedIds,
        props.defaultCollapsedIds ?? NO_IDS,
        props.onCollapsedChange,
    )
    const [selection, setSelection] = useControlled<GanttSelection>(
        props.selection,
        props.defaultSelection ?? null,
        props.onSelectionChange,
    )
    const history = useHistory(data)

    const [copied, setCopied] = useState<GanttBar | null>(null)
    const [editing, setEditing] = useState<EditingCell | null>(null)
    const [dialog, setDialog] = useState<DialogState | null>(null)
    const [menu, setMenu] = useState<MenuState | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [reveal, setReveal] = useState<Reveal | null>(null)
    const [fullscreen, setFullscreen] = useState(false)
    const [today] = useState(currentDay)

    const locale = props.locale ?? "en"
    const labels = useMemo(() => resolveLabels(locale, props.labels), [locale, props.labels])
    const format = useMemo(() => createFormatter(locale), [locale])
    const columns = useMemo(
        () => resolveColumns(props.columns, labels, format),
        [props.columns, labels, format],
    )
    const holidays = useMemo(() => holidayMap(props.holidays), [props.holidays])
    const weekend = useMemo(() => new Set(props.weekend ?? WEEKEND), [props.weekend])

    const tree = useMemo(() => buildTree(data.tasks), [data.tasks])
    const collapsed = useMemo(() => new Set(collapsedIds), [collapsedIds])
    const rows = useMemo(() => visibleNodes(tree, collapsed), [tree, collapsed])
    const rowIndex = useMemo(() => new Map(rows.map((row, i) => [row.task.id, i])), [rows])
    const bars = useMemo(() => indexBars(data.bars), [data.bars])
    const ranges = useMemo(() => taskRanges(tree, bars), [tree, bars])

    const auto = useMemo(
        () => autoPeriod(data.bars, props.guides, today),
        [data.bars, props.guides, today],
    )
    const start = parseDay(props.startDate) ?? auto.start
    const end = parseDay(props.endDate) ?? auto.end
    const { weekStartsOn = 1, columnsPerMonth = 4, columnWidth } = props
    const width =
        (typeof columnWidth === "number" ? columnWidth : columnWidth?.[scale]) ??
        DEFAULT_COLUMN_WIDTH[scale]
    const timeline = useMemo(
        () =>
            buildTimeline({
                scale,
                start,
                end,
                weekStartsOn,
                columnsPerMonth,
                columnWidth: Math.max(4, width),
            }),
        [scale, start, end, weekStartsOn, columnsPerMonth, width],
    )
    const { rowHeight = 36, barHeight = 20 } = props
    const size = useMemo(
        () => ({ rowHeight, barHeight: Math.min(barHeight, rowHeight) }),
        [rowHeight, barHeight],
    )

    const features = { ...DEFAULT_FEATURES, ...props.features }
    const state: GanttState = {
        props,
        labels,
        format,
        components: {
            BarContent: props.components?.BarContent ?? BarContent,
            // null は「出さない」の指定なので、undefined のときだけ既定を使う。
            BarEditor:
                props.components?.BarEditor === undefined ? BarEditor : props.components.BarEditor,
            EventEditor:
                props.components?.EventEditor === undefined
                    ? EventEditor
                    : props.components.EventEditor,
        },
        linkTypes: props.linkTypes ?? DEFAULT_LINK_TYPES,
        data,
        tree,
        rows,
        rowIndex,
        bars,
        ranges,
        timeline,
        size,
        columns,
        holidays,
        weekend,
        today,
        scale,
        mode,
        showBars,
        selection,
        collapsed,
        canUndo: history.canUndo,
        canRedo: history.canRedo,
        can: (feature, task, bar) =>
            !props.readOnly && features[feature] && !task?.readOnly && !bar?.readOnly,
        copied,
        editing,
        dialog,
        menu,
        notice,
        reveal,
        fullscreen,
    }
    const setters: GanttSetters = {
        publish: (next, kind) => {
            history.record(next, kind)
            setData(next)
        },
        history: history.peek,
        setScale,
        setMode,
        setShowBars,
        setSelection,
        setCollapsed,
        setCopied,
        setEditing,
        setDialog,
        setMenu,
        setNotice,
        setReveal,
        setFullscreen,
    }

    const latest = useLatest({ ...state, ...setters })
    const [getState] = useState(() => () => latest.current)
    const [actions] = useState(() => createActions(getState))
    return {
        gantt: {
            ...state,
            actions,
            setScale,
            setMode,
            setShowBars,
            setEditing,
            setFullscreen,
            setNotice,
        },
        getState,
    }
}
