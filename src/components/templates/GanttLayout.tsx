import {
    useCallback,
    useId,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
} from "react"
import { flushSync } from "react-dom"
import { fitColumns } from "../../engine/columns"
import type { GanttEngine } from "../../engine/engine"
import { handleKey } from "../../engine/keyboard"
import { taskOf, type GanttView } from "../../engine/view"
import { trackPointer } from "../../hooks/trackPointer"
import { GanttContext } from "../../hooks/useGantt"
import { useScrollPosition } from "../../hooks/useScrollPosition"
import { useViewport } from "../../hooks/useViewport"
import { parseDay } from "../../model/dates"
import { barRect } from "../../model/layout"
import { clamp } from "../../model/timeline"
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

const EDITABLE = "input, select, textarea, [contenteditable]"

/** 元に戻す・やり直すのキーか。 */
const isHistoryKey = (e: KeyboardEvent): boolean =>
    (e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)

/** 部品の配置と、スクロール・フォーカス・キーの受け取り。 */
export const GanttLayout = ({ engine, view, props }: Props) => {
    const { actions, view: getView } = engine
    const { timeline, layout, labels, columns } = view
    const { fullscreen } = view.state
    const rootRef = useRef<HTMLDivElement>(null)
    const headRowId = useId()
    const scrollerRef = useRef<HTMLDivElement>(null)
    const headRef = useRef<HTMLDivElement>(null)
    const viewport = useViewport(scrollerRef)

    // --- 表の幅 ---
    const [resized, setResized] = useState<number | null>(null)
    const natural = props.tableWidth ?? columns.reduce((sum, column) => sum + column.width, 0)
    const maxTableWidth = Math.max(MIN_TABLE_WIDTH, Math.round(viewport.width * MAX_TABLE_RATIO))
    const fit = (width: number) => Math.round(clamp(width, MIN_TABLE_WIDTH, maxTableWidth))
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
    const refocusQuietly = useCallback(() => {
        // focusVisible は、対応するブラウザだけで効く。
        const quiet: FocusOptions & { focusVisible?: boolean } = {
            preventScroll: true,
            focusVisible: false,
        }
        scrollerRef.current?.focus(quiet)
    }, [])

    /** 行の中の小さなボタンにフォーカスを取られず、キー操作を続けられるようにする。 */
    const onMouseDown = (e: MouseEvent) => {
        // 枠そのもの（スクロールバー）と、入力するものは、ブラウザに任せる。
        if (!(e.target instanceof Element) || e.target === scrollerRef.current) return
        if (e.target.closest("input, select, textarea, a")) return
        const button = e.target.closest("button")
        if (button && button.tabIndex >= 0) return
        e.preventDefault()
        refocusQuietly()
    }

    // --- 全画面 ---
    // transform などを持つ祖先があると、fixed は画面ではなくその祖先に合わせて広がる。
    // そのときだけ最前面の層に移す。いつも移すと、ホストが重ねて出す部品まで隠してしまう。
    useLayoutEffect(() => {
        const el = rootRef.current
        if (!fullscreen || !el) return
        const { clientWidth, clientHeight } = document.documentElement
        const box = el.getBoundingClientRect()
        const gaps = [box.left, box.top, box.width - clientWidth, box.height - clientHeight]
        if (gaps.every((gap) => Math.abs(gap) < 2)) return
        el.setAttribute("popover", "manual")
        el.showPopover()
        return () => el.removeAttribute("popover")
    }, [fullscreen])

    // --- キー ---
    /** 選んでいるものの左下。要素は、画面の外にあると描かれていないので、計算で求める。 */
    const selectionCorner = (el: HTMLElement): { x: number; y: number } => {
        const { selection, bars } = view
        const box = el.getBoundingClientRect()
        const origin = {
            x: box.left + tableWidth - el.scrollLeft,
            y: box.top + (headRef.current?.offsetHeight ?? 0) - el.scrollTop,
        }
        let x = box.left
        let y = origin.y
        if (selection?.type === "link") {
            const line = el.querySelector(`[data-vox-link="${CSS.escape(selection.id)}"]`)
            const { left, bottom } = line?.getBoundingClientRect() ?? { left: x, bottom: y }
            x = left
            y = bottom
        } else if (selection) {
            const placed = selection.type === "bar" ? bars.byId.get(selection.id) : undefined
            const row = layout.find(placed ? placed.bar.taskId : selection.id)
            const rect = placed && barRect(timeline, layout, placed)
            if (rect) x = origin.x + rect.x
            if (rect) y += rect.y + rect.height
            else if (row) y += row.top + row.height
        }
        return { x: clamp(x, box.left, box.right) + 24, y: clamp(y, box.top, box.bottom) }
    }

    const openSelectionMenu = () => {
        const { selection, bars, data } = view
        const el = scrollerRef.current
        if (!selection || !el) return
        const { type, id } = selection
        // 画面の外にあれば、先に見える位置へ出す。
        if (type !== "link") flushSync(() => actions.reveal({ type, id }))
        const { x, y } = selectionCorner(el)
        const bar = type === "bar" ? bars.byId.get(id)?.bar : undefined
        const link = type === "link" ? data.links?.find((item) => item.id === id) : undefined
        const task = taskOf(view, bar ? bar.taskId : id)
        if (link) actions.openMenu({ type: "link", link }, x, y)
        else if (bar && task) actions.openMenu({ type: "bar", bar, task }, x, y)
        else if (task) actions.openMenu({ type: "task", task }, x, y)
    }

    const onKeyDown = (e: KeyboardEvent) => {
        // 入力欄やボタンの上のキーは、その部品のもの。
        // ただし「元に戻す」は、ツールバーにフォーカスがあっても効くようにする。
        const own = e.target === scrollerRef.current
        const editable = e.target instanceof Element && e.target.closest(EDITABLE) !== null
        if (own || (isHistoryKey(e) && !editable)) {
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
            scrollToToday: actions.showToday,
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
                columns: fitColumns(columns, tableWidth),
                headRowId,
                refocus,
                refocusQuietly,
            }}
        >
            <div
                ref={rootRef}
                className={className.filter(Boolean).join(" ")}
                style={props.style}
                data-vox-theme={props.theme ?? "system"}
                lang={view.locale}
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
                        aria-valuemax={maxTableWidth}
                        tabIndex={0}
                        onPointerDown={onSplitterDown}
                        // 画面の文字が選ばれていると、ブラウザがその文字のドラッグを始め、幅を変えられなくなる。
                        onDragStart={(e) => e.preventDefault()}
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
