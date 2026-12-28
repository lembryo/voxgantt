import {
    useImperativeHandle,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
    type Ref,
} from "react"
import { parseDay } from "../../core/dates"
import { ancestorIds } from "../../core/tree"
import { trackPointer } from "../../hooks/trackPointer"
import { useScrollPosition } from "../../hooks/useScrollPosition"
import { useViewport } from "../../hooks/useViewport"
import { GanttContext } from "../../state/context"
import { handleKey } from "../../state/keyboard"
import type { GanttState } from "../../state/types"
import type { Gantt } from "../../state/useGantt"
import type { VoxGanttHandle } from "../../types"
import { Overlays } from "../organisms/Overlays"
import { StatusBar } from "../organisms/StatusBar"
import { TableHeader } from "../organisms/TableHeader"
import { TaskTable } from "../organisms/TaskTable"
import { TimelineBody } from "../organisms/TimelineBody"
import { TimelineHeader } from "../organisms/TimelineHeader"
import { Toolbar } from "../organisms/Toolbar"

type Props = {
    gantt: Gantt
    getState: () => GanttState
    handleRef?: Ref<VoxGanttHandle>
}

const MIN_TABLE_WIDTH = 100
/** 狭い画面でも日程が見えるよう、表の幅をここまでに抑える。 */
const MAX_TABLE_RATIO = 0.6

/** 部品の配置と、スクロール・フォーカスの管理。 */
export const GanttLayout = ({ gantt, getState, handleRef }: Props) => {
    const { props, timeline, actions, labels, columns, rows, size } = gantt
    const scrollerRef = useRef<HTMLDivElement>(null)
    const headerRef = useRef<HTMLDivElement>(null)
    const viewport = useViewport(scrollerRef)

    const [resized, setResized] = useState<number | null>(null)
    const natural = props.tableWidth ?? columns.reduce((sum, column) => sum + column.width, 0)
    const clampWidth = (width: number) =>
        Math.round(Math.max(MIN_TABLE_WIDTH, Math.min(width, viewport.width * MAX_TABLE_RATIO)))
    const tableWidth = clampWidth(resized ?? natural)

    const onScroll = useScrollPosition(gantt, scrollerRef, headerRef, tableWidth)
    const refocus = () => scrollerRef.current?.focus({ preventScroll: true })
    /** マウスで触れたときは、フォーカスの枠を出さない（対応するブラウザだけ）。 */
    const refocusQuietly = () => {
        const options: FocusOptions & { focusVisible?: boolean } = {
            preventScroll: true,
            focusVisible: false,
        }
        scrollerRef.current?.focus(options)
    }

    useImperativeHandle(handleRef, (): VoxGanttHandle => {
        const openAncestors = (id: string) => actions.expand(ancestorIds(getState().tree, id))
        return {
            getData: () => getState().data,
            undo: actions.undo,
            redo: actions.redo,
            scrollToDate: (date) => {
                const day = parseDay(date)
                if (day !== null) actions.reveal({ kind: "date", day })
            },
            scrollToToday: () => actions.reveal({ kind: "date", day: getState().today }),
            scrollToTask: (id) => {
                openAncestors(id)
                actions.reveal({ kind: "task", id })
            },
            scrollToBar: (id) => {
                const placed = getState().bars.byId.get(id)
                if (!placed) return
                openAncestors(placed.bar.taskId)
                actions.reveal({ kind: "bar", id })
            },
            select: actions.select,
            openBarEditor: actions.openBar,
            expandAll: actions.expandAll,
            collapseAll: actions.collapseAll,
        }
    }, [actions, getState])

    // --- 表の幅 ---
    const onSplitterDown = (e: PointerEvent) => {
        if (e.button !== 0) return
        const { clientX } = e
        trackPointer(e, {
            onMove: (x) => setResized(clampWidth(tableWidth + x - clientX)),
            onEnd: ({ cancelled }) => {
                if (cancelled) setResized(resized)
            },
        })
    }
    const onSplitterKey = (e: KeyboardEvent) => {
        const step = e.key === "ArrowLeft" ? -16 : e.key === "ArrowRight" ? 16 : 0
        if (step === 0) return
        e.preventDefault()
        setResized(clampWidth(tableWidth + step))
    }

    // --- キー操作 ---
    const openSelectionMenu = () => {
        const { selection, tree, bars, data } = gantt
        if (!selection) return
        const { type, id } = selection
        const box = scrollerRef.current
            ?.querySelector(`[data-vox-${type}="${CSS.escape(id)}"]`)
            ?.getBoundingClientRect()
        const x = (box?.left ?? 0) + 24
        const y = box?.bottom ?? 0
        const bar = type === "bar" ? bars.byId.get(id)?.bar : undefined
        const task = tree.byId.get(bar ? bar.taskId : id)?.task
        const link = type === "link" ? data.links?.find((l) => l.id === id) : undefined
        if (type === "bar" && bar && task) actions.openMenu({ type, bar, task }, x, y)
        else if (type === "link" && link) actions.openMenu({ type, link }, x, y)
        else if (type === "task" && task) actions.openMenu({ type, task }, x, y)
    }

    const onKeyDown = (e: KeyboardEvent) => {
        // 入力欄やボタンの上のキーは、その部品のもの。
        if (e.target === scrollerRef.current) {
            props.onKeyDown?.(e)
            if (e.defaultPrevented) return
            const menuKey = e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)
            if (menuKey) openSelectionMenu()
            if (menuKey || handleKey(e, gantt, actions)) {
                e.preventDefault()
                return
            }
        }
        if (e.key === "Escape" && gantt.fullscreen) gantt.setFullscreen(false)
    }

    /** 行の中の小さなボタンにフォーカスを取られず、キー操作を続けられるようにする。 */
    const onMouseDown = (e: MouseEvent) => {
        if (!(e.target instanceof Element) || e.target.closest("input, select, textarea, a")) return
        // 枠そのもの（スクロールバー）は、ブラウザに任せる。
        if (e.target === scrollerRef.current) return
        const button = e.target.closest("button")
        if (button && button.tabIndex >= 0) return
        e.preventDefault()
        refocusQuietly()
    }

    const className = ["vox-gantt", gantt.fullscreen && "vox-gantt--fullscreen", props.className]
    return (
        <GanttContext value={gantt}>
            <div
                className={className.filter(Boolean).join(" ")}
                style={props.style}
                data-vox-theme={props.theme ?? "system"}
                lang={props.locale}
                onKeyDown={onKeyDown}
            >
                <Toolbar />
                <div
                    className="vox-gantt-main"
                    style={
                        {
                            "--vox-table-width": `${tableWidth}px`,
                            "--vox-row-height": `${size.rowHeight}px`,
                        } as CSSProperties
                    }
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
                            <div ref={headerRef} className="vox-gantt-head">
                                <div className="vox-gantt-table-head">
                                    <TableHeader />
                                </div>
                                <div className="vox-gantt-timeline-head">
                                    <TimelineHeader viewport={viewport} tableWidth={tableWidth} />
                                </div>
                            </div>
                            <div
                                className="vox-gantt-body"
                                style={{ height: rows.length * size.rowHeight }}
                            >
                                <TaskTable
                                    viewport={viewport}
                                    scrollerRef={scrollerRef}
                                    headerRef={headerRef}
                                    onRefocus={refocus}
                                />
                                <TimelineBody
                                    viewport={viewport}
                                    tableWidth={tableWidth}
                                    scrollerRef={scrollerRef}
                                    headerRef={headerRef}
                                />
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
                    {rows.length === 0 && <p className="vox-gantt-empty">{labels.empty}</p>}
                </div>
                <StatusBar />
                <Overlays onRefocus={refocus} />
            </div>
        </GanttContext>
    )
}
