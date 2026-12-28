import {
    useCallback,
    useImperativeHandle,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
} from "react"
import type { GanttEngine } from "../../engine/engine"
import { handleKey } from "../../engine/keyboard"
import { taskOf, type GanttView } from "../../engine/view"
import { trackPointer } from "../../hooks/trackPointer"
import { GanttContext } from "../../hooks/useGantt"
import { useScrollPosition } from "../../hooks/useScrollPosition"
import { useViewport } from "../../hooks/useViewport"
import { parseDay } from "../../model/dates"
import type { VoxGanttHandle, VoxGanttProps } from "../../types"
import { Overlays } from "../organisms/Overlays"
import { StatusBar } from "../organisms/StatusBar"
import { TableHeader } from "../organisms/TableHeader"
import { TaskTable } from "../organisms/TaskTable"
import { TimelineBody } from "../organisms/TimelineBody"
import { TimelineHeader } from "../organisms/TimelineHeader"
import { Toolbar } from "../organisms/Toolbar"

type Props = { engine: GanttEngine; view: GanttView; props: VoxGanttProps }

const MIN_TABLE_WIDTH = 100
/** 狭い画面でも日程が見えるよう、表の幅をここまでに抑える。 */
const MAX_TABLE_RATIO = 0.6

/** 部品の配置と、スクロール・フォーカス・キーの受け取り。 */
export const GanttLayout = ({ engine, view, props }: Props) => {
    const { actions, view: getView } = engine
    const { timeline, layout, labels, columns } = view
    const { fullscreen } = view.state
    const scrollerRef = useRef<HTMLDivElement>(null)
    const headRef = useRef<HTMLDivElement>(null)
    const viewport = useViewport(scrollerRef)

    // --- 表の幅 ---
    const [resized, setResized] = useState<number | null>(null)
    const natural = props.tableWidth ?? columns.reduce((sum, column) => sum + column.width, 0)
    const fit = (width: number) =>
        Math.round(Math.max(MIN_TABLE_WIDTH, Math.min(width, viewport.width * MAX_TABLE_RATIO)))
    const tableWidth = fit(resized ?? natural)

    const onSplitterDown = (e: PointerEvent) => {
        if (e.button !== 0) return
        const from = e.clientX
        trackPointer(e, {
            onMove: (x) => setResized(fit(tableWidth + x - from)),
            onEnd: ({ cancelled }) => {
                if (cancelled) setResized(resized)
            },
        })
    }
    const onSplitterKey = (e: KeyboardEvent) => {
        const step = e.key === "ArrowLeft" ? -16 : e.key === "ArrowRight" ? 16 : 0
        if (step === 0) return
        e.preventDefault()
        setResized(fit(tableWidth + step))
    }

    // --- スクロールとフォーカス ---
    const onScroll = useScrollPosition(view, scrollerRef, headRef, tableWidth)
    const refocus = useCallback(() => scrollerRef.current?.focus({ preventScroll: true }), [])

    /** 行の中の小さなボタンにフォーカスを取られず、キー操作を続けられるようにする。 */
    const onMouseDown = (e: MouseEvent) => {
        // 枠そのもの（スクロールバー）と、入力するものは、ブラウザに任せる。
        if (!(e.target instanceof Element) || e.target === scrollerRef.current) return
        if (e.target.closest("input, select, textarea, a")) return
        const button = e.target.closest("button")
        if (button && button.tabIndex >= 0) return
        e.preventDefault()
        // マウスで触れたときは、フォーカスの枠を出さない（対応するブラウザだけ）。
        const quiet: FocusOptions & { focusVisible?: boolean } = {
            preventScroll: true,
            focusVisible: false,
        }
        scrollerRef.current?.focus(quiet)
    }

    // --- キー ---
    const openSelectionMenu = () => {
        const { selection, bars, data } = view
        if (!selection) return
        const { type, id } = selection
        const box = scrollerRef.current
            ?.querySelector(`[data-vox-${type}="${CSS.escape(id)}"]`)
            ?.getBoundingClientRect()
        const x = (box?.left ?? 0) + 24
        const y = box?.bottom ?? 0
        const bar = type === "bar" ? bars.byId.get(id)?.bar : undefined
        const link = type === "link" ? data.links?.find((item) => item.id === id) : undefined
        const task = taskOf(view, bar ? bar.taskId : id)
        if (link) actions.openMenu({ type: "link", link }, x, y)
        else if (bar && task) actions.openMenu({ type: "bar", bar, task }, x, y)
        else if (task) actions.openMenu({ type: "task", task }, x, y)
    }

    const onKeyDown = (e: KeyboardEvent) => {
        // 入力欄やボタンの上のキーは、その部品のもの。
        if (e.target === scrollerRef.current) {
            props.onKeyDown?.(e)
            if (e.defaultPrevented) return
            const menuKey = e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)
            if (menuKey) openSelectionMenu()
            if (menuKey || handleKey(e, view, actions)) {
                e.preventDefault()
                return
            }
        }
        if (e.key === "Escape" && fullscreen) actions.setFullscreen(false)
    }

    // --- 外からの操作 ---
    useImperativeHandle(
        props.ref,
        (): VoxGanttHandle => ({
            getData: () => getView().data,
            undo: actions.undo,
            redo: actions.redo,
            scrollToDate: (date) => {
                const day = parseDay(date)
                if (day !== null) actions.reveal({ type: "date", day })
            },
            scrollToToday: () => actions.reveal({ type: "date", day: getView().today }),
            scrollToTask: (id) => actions.reveal({ type: "task", id }),
            scrollToBar: (id) => actions.reveal({ type: "bar", id }),
            select: actions.select,
            openBarEditor: actions.openBar,
            expandAll: actions.expandAll,
            collapseAll: actions.collapseAll,
        }),
        [actions, getView],
    )

    const className = ["vox-gantt", fullscreen && "vox-gantt--fullscreen", props.className]
    return (
        <GanttContext
            value={{
                view,
                getView,
                actions,
                props,
                scrollerRef,
                headRef,
                viewport,
                tableWidth,
                refocus,
            }}
        >
            <div
                className={className.filter(Boolean).join(" ")}
                style={props.style}
                data-vox-theme={props.theme ?? "system"}
                lang={props.locale ?? "en"}
                onKeyDown={onKeyDown}
            >
                <Toolbar />
                <div
                    className="vox-gantt-main"
                    style={{ "--_table-width": `${tableWidth}px` } as CSSProperties}
                >
                    <div
                        ref={scrollerRef}
                        className="vox-gantt-scroller"
                        role="group"
                        aria-label={labels.chart}
                        tabIndex={0}
                        onScroll={onScroll}
                        onMouseDown={onMouseDown}
                    >
                        <div
                            className="vox-gantt-canvas"
                            style={{ width: tableWidth + timeline.width }}
                        >
                            <div ref={headRef} className="vox-gantt-head">
                                <div className="vox-gantt-table-head">
                                    <TableHeader />
                                </div>
                                <div className="vox-gantt-timeline-head">
                                    <TimelineHeader />
                                </div>
                            </div>
                            <div className="vox-gantt-body" style={{ height: layout.height }}>
                                <TaskTable />
                                <TimelineBody />
                            </div>
                        </div>
                    </div>
                    <div
                        className="vox-gantt-splitter"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={labels.splitter}
                        aria-valuenow={tableWidth}
                        aria-valuemin={MIN_TABLE_WIDTH}
                        tabIndex={0}
                        onPointerDown={onSplitterDown}
                        onKeyDown={onSplitterKey}
                        onDoubleClick={() => setResized(null)}
                    />
                    {layout.rows.length === 0 && <p className="vox-gantt-empty">{labels.empty}</p>}
                </div>
                <StatusBar />
                <Overlays />
            </div>
        </GanttContext>
    )
}
