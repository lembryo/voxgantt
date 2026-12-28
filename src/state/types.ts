import type { ReactNode } from "react"
import type { BarIndex, RowSize, TaskRange } from "../core/bars"
import type { DateFormatter } from "../core/format"
import type { Timeline } from "../core/timeline"
import type { TaskNode, TaskTree } from "../core/tree"
import type {
    ColumnContext,
    GanttBar,
    GanttComponents,
    GanttData,
    GanttEvent,
    GanttFeatures,
    GanttLabels,
    GanttLinkType,
    GanttMenuItem,
    GanttMode,
    GanttScale,
    GanttSelection,
    GanttTask,
    VoxGanttProps,
} from "../types"

export type ResolvedColumn = {
    id: string
    header: ReactNode
    width: number
    align: "left" | "center" | "right"
    value: (ctx: ColumnContext) => string | number | null | undefined
    render?: (ctx: ColumnContext) => ReactNode
    parse?: (text: string, ctx: ColumnContext) => Partial<GanttTask> | string
}

export type DialogState =
    | { kind: "bar"; bar: GanttBar; isNew: boolean }
    | { kind: "event"; event: GanttEvent; isNew: boolean }
    | { kind: "confirm"; message: string; resolve: (ok: boolean) => void }

export type MenuState = { x: number; y: number; items: GanttMenuItem[] }

/** 見える位置に出したいもの。seq は同じ対象を続けて指定できるようにするための連番。 */
export type Reveal = { seq: number } & (
    { kind: "task"; id: string } | { kind: "bar"; id: string } | { kind: "date"; day: number }
)

export type EditingCell = { taskId: string; columnId: string }

/** 画面を描くのに必要な、計算済みの状態。 */
export type GanttState = {
    props: VoxGanttProps
    labels: GanttLabels
    format: DateFormatter
    components: Required<GanttComponents>
    linkTypes: GanttLinkType[]

    data: GanttData
    tree: TaskTree
    /** 画面に出る行（たたまれた子孫を除く）。 */
    rows: TaskNode[]
    rowIndex: Map<string, number>
    bars: BarIndex
    ranges: Map<string, TaskRange>

    timeline: Timeline
    size: RowSize
    columns: ResolvedColumn[]
    /** 休日の名前（名前が無ければ空文字）。 */
    holidays: Map<number, string>
    weekend: Set<number>
    today: number

    scale: GanttScale
    mode: GanttMode
    showBars: boolean
    selection: GanttSelection
    collapsed: ReadonlySet<string>
    canUndo: boolean
    canRedo: boolean
    can: (
        feature: keyof GanttFeatures,
        task?: Pick<GanttTask, "readOnly">,
        bar?: Pick<GanttBar, "readOnly">,
    ) => boolean

    copied: GanttBar | null
    editing: EditingCell | null
    dialog: DialogState | null
    menu: MenuState | null
    notice: string | null
    reveal: Reveal | null
    fullscreen: boolean
}

export type GanttSetters = {
    /** 新しいデータを履歴とホストへ渡す。 */
    publish: (next: GanttData, kind: "edit" | "undo" | "redo") => void
    /** 元に戻す・やり直す先のデータ。無ければ undefined。 */
    history: (direction: "undo" | "redo") => GanttData | undefined
    setScale: (scale: GanttScale) => void
    setMode: (mode: GanttMode) => void
    setShowBars: (show: boolean) => void
    setSelection: (selection: GanttSelection) => void
    setCollapsed: (ids: string[]) => void
    setCopied: (bar: GanttBar | null) => void
    setEditing: (cell: EditingCell | null) => void
    setDialog: (dialog: DialogState | null) => void
    setMenu: (menu: MenuState | null) => void
    setNotice: (notice: string | null) => void
    setReveal: (reveal: Reveal) => void
    setFullscreen: (fullscreen: boolean) => void
}
