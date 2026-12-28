import {
    useMemo,
    useState,
    type CSSProperties,
    type MouseEvent,
    type PointerEvent,
    type RefObject,
} from "react"
import { barRange, rangeRect, type BarRect, type PlacedBar } from "../../core/bars"
import { formatDay } from "../../core/dates"
import { linkPath, linkTypeOf } from "../../core/links"
import type { DayRange } from "../../core/timeline"
import { useTimelineDrag } from "../../hooks/useTimelineDrag"
import type { Viewport } from "../../hooks/useViewport"
import { useGanttContext } from "../../state/context"
import { barLabel, dayKind, describeBar } from "../../state/describe"
import type { GanttBar, GanttGuide, GanttTask } from "../../types"
import { IconButton } from "../atoms/Button"
import { BarView } from "../molecules/BarView"
import { LaneView } from "../molecules/LaneView"
import { LinkView } from "../molecules/LinkView"

type Props = {
    viewport: Viewport
    tableWidth: number
    scrollerRef: RefObject<HTMLDivElement | null>
    headerRef: RefObject<HTMLDivElement | null>
}

type Cell = { task: GanttTask; row: number; day: number }

const NEW_BAR: GanttBar = { id: "", taskId: "", start: "", end: "" }

/** 日程の本体（マス目・バー・矢印）。 */
export const TimelineBody = ({ viewport, tableWidth, scrollerRef, headerRef }: Props) => {
    const gantt = useGanttContext()
    const { timeline, rows, rowIndex, size, bars, data, tree, actions, props } = gantt
    const { showBars, mode, can, selection, copied, components } = gantt
    const { rowHeight } = size
    const { columnWidth } = timeline
    const { drag, start } = useTimelineDrag(gantt, { scrollerRef, headerRef, tableWidth })
    /** コピーモードで、貼り付け先として指しているマス。 */
    const [hover, setHover] = useState<Cell | null>(null)

    const from = Math.max(0, Math.floor(viewport.top / rowHeight))
    const to = Math.min(rows.length, Math.ceil(viewport.bottom / rowHeight))
    const visibleRows = rows.slice(from, to)
    const bodyHeight = rows.length * rowHeight

    const days =
        timeline.scale === "day"
            ? timeline.columns.slice(
                  Math.max(0, Math.floor(viewport.left / columnWidth)),
                  Math.max(0, Math.ceil(viewport.right / columnWidth)),
              )
            : []

    const guides = useMemo(() => {
        const map = new Map<string, GanttGuide[]>()
        for (const guide of props.guides ?? []) {
            const list = map.get(guide.taskId)
            if (list) list.push(guide)
            else map.set(guide.taskId, [guide])
        }
        return map
    }, [props.guides])

    const links = useMemo(() => {
        if (!showBars) return []
        const rectOf = (barId: string): BarRect | null => {
            const placed = bars.byId.get(barId)
            const row = placed && rowIndex.get(placed.bar.taskId)
            return row === undefined
                ? null
                : rangeRect(timeline, placed as PlacedBar, row, size, placed, placed?.bar.milestone)
        }
        return (data.links ?? []).flatMap((link) => {
            const a = rectOf(link.from)
            const b = rectOf(link.to)
            return a && b ? [{ link, path: linkPath(a, b, link.type, size.rowHeight) }] : []
        })
    }, [showBars, bars, rowIndex, timeline, size, data.links])
    const visibleLinks = links.filter(
        ({ path }) =>
            path.right >= viewport.left &&
            path.left <= viewport.right &&
            path.bottom >= viewport.top &&
            path.top <= viewport.bottom,
    )
    const selectedLink =
        selection?.type === "link" ? links.find(({ link }) => link.id === selection.id) : undefined

    // --- 位置から対象を求める ---
    const cellAt = (e: MouseEvent<HTMLDivElement>): Cell | null => {
        const box = e.currentTarget.getBoundingClientRect()
        const row = Math.floor((e.clientY - box.top) / rowHeight)
        const task = rows[row]?.task
        if (!task) return null
        const x = e.clientX - box.left
        const day =
            props.snap === "column" ? timeline.columnAt(x).start : Math.floor(timeline.xToDay(x))
        return { task, row, day: Math.min(timeline.end, Math.max(timeline.start, day)) }
    }
    const idAt = (e: MouseEvent, name: "bar" | "link"): string | undefined => {
        const el = e.target instanceof Element ? e.target.closest(`[data-vox-${name}]`) : null
        return el?.getAttribute(`data-vox-${name}`) ?? undefined
    }

    const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
        if (e.target instanceof Element && e.target.closest("button")) return
        const barId = idAt(e, "bar")
        const cell = cellAt(e)
        if (barId !== undefined) {
            if (mode === "select") actions.openBar(barId)
        } else if (cell && idAt(e, "link") === undefined) {
            if (mode === "copy" && copied) actions.pasteBar(copied, cell.task.id, cell.day)
            if (mode === "select") {
                const column = timeline.columnAt(timeline.dayToX(cell.day))
                actions.createBar(cell.task.id, { start: column.start, end: column.end })
            }
        }
    }

    const onContextMenu = (e: MouseEvent<HTMLDivElement>) => {
        e.preventDefault()
        const barId = idAt(e, "bar")
        const linkId = idAt(e, "link")
        const bar = barId === undefined ? undefined : bars.byId.get(barId)?.bar
        const barTask = bar && tree.byId.get(bar.taskId)?.task
        const link = data.links?.find(({ id }) => id === linkId)
        const cell = cellAt(e)
        if (bar && barTask) {
            actions.select({ type: "bar", id: bar.id })
            actions.openMenu({ type: "bar", bar, task: barTask }, e.clientX, e.clientY)
        } else if (link) {
            actions.select({ type: "link", id: link.id })
            actions.openMenu({ type: "link", link }, e.clientX, e.clientY)
        } else if (cell) {
            const date = formatDay(cell.day)
            actions.select({ type: "task", id: cell.task.id })
            actions.openMenu({ type: "cell", task: cell.task, date }, e.clientX, e.clientY)
        }
    }

    const pasting = mode === "copy" ? copied : null
    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!pasting) return
        const cell = idAt(e, "bar") === undefined ? cellAt(e) : null
        if (cell?.row !== hover?.row || cell?.day !== hover?.day) setHover(cell)
    }

    // --- 見本（ドラッグ中と、貼り付け先） ---
    const renderGhost = (
        bar: GanttBar,
        range: DayRange,
        row: number,
        blocked: boolean,
        placement?: PlacedBar,
    ) => {
        const task = rows[row]?.task
        const rect = task && rangeRect(timeline, range, row, size, placement, bar.milestone)
        return (
            rect && (
                <BarView
                    bar={bar}
                    task={task}
                    label={gantt.format.range(range.start, range.end)}
                    description=""
                    rect={rect}
                    ghost={blocked ? "blocked" : "ok"}
                    Content={components.BarContent}
                />
            )
        )
    }

    let ghost = null
    let linkPreview = null
    if (drag?.kind === "place") {
        const { source, copy, range, row, blocked } = drag
        // 同じ行で動かす間は、重なりの段も保つ。
        const placement =
            source && !copy && rows[row]?.task.id === source.bar.taskId ? source : undefined
        ghost = renderGhost(source?.bar ?? NEW_BAR, range, row, blocked, placement)
    } else if (drag?.kind === "link") {
        const { source, side, target, type, x, y } = drag
        const rectOf = (placed: PlacedBar) => {
            const row = rowIndex.get(placed.bar.taskId) ?? 0
            return rangeRect(timeline, placed, row, size, placed, placed.bar.milestone)
        }
        const a = rectOf(source)
        const b = target && type ? rectOf(target) : { x, y, width: 0, height: 0 }
        if (a && b) {
            linkPreview = linkPath(a, b, (target && type) || linkTypeOf(side, "start"), rowHeight)
        }
    } else if (pasting && hover) {
        const length = barRange(pasting)
        if (length) {
            const range = { start: hover.day, end: hover.day + length.end - length.start }
            const blocked =
                !can("barCopy", hover.task) || actions.overlapError(hover.task.id, range) !== null
            ghost = renderGhost(pasting, range, hover.row, blocked)
        }
    }

    const renderBar = (placed: PlacedBar, task: GanttTask, row: number) => {
        const { bar } = placed
        const rect = rangeRect(timeline, placed, row, size, placed, bar.milestone)
        if (!rect || rect.x + rect.width < viewport.left || rect.x > viewport.right) return null
        const isTarget = drag?.kind === "link" && drag.target?.bar.id === bar.id
        return (
            <BarView
                key={bar.id}
                bar={bar}
                task={task}
                label={barLabel(gantt, bar, task, rect.width)}
                description={describeBar(gantt, bar.id)}
                rect={rect}
                selected={selection?.type === "bar" && selection.id === bar.id}
                dimmed={drag?.kind === "place" && !drag.copy && drag.source?.bar.id === bar.id}
                copied={copied?.id === bar.id}
                target={isTarget ? (drag.blocked ? "blocked" : "ok") : undefined}
                movable={can("barMove", task, bar)}
                resizable={mode === "select" && !bar.milestone && can("barResize", task, bar)}
                linkable={mode !== "copy" && can("linkCreate")}
                Content={components.BarContent}
            />
        )
    }

    const now = gantt.today
    return (
        <div
            className="vox-gantt-timeline"
            role="group"
            aria-label={gantt.labels.timeline}
            data-mode={mode}
            data-dragging={drag?.kind}
            style={
                {
                    width: timeline.width,
                    height: bodyHeight,
                    "--vox-column-width": `${columnWidth}px`,
                } as CSSProperties
            }
            onPointerDown={(e) => {
                if (!(e.target instanceof Element && e.target.closest("button"))) start(e)
            }}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHover(null)}
            onDoubleClick={onDoubleClick}
            onContextMenu={onContextMenu}
        >
            {days.map((column) => {
                const kind = dayKind(gantt, column.start)
                return (
                    kind && (
                        <div
                            key={column.index}
                            className="vox-gantt-day-off"
                            data-day={kind}
                            style={{ left: column.index * columnWidth, width: columnWidth }}
                        />
                    )
                )
            })}
            {visibleRows.map(({ task }, i) => (
                <LaneView
                    key={task.id}
                    task={task}
                    row={from + i}
                    guides={guides.get(task.id)}
                    days={days}
                />
            ))}
            {props.showToday !== false && now >= timeline.start && now <= timeline.end && (
                <div className="vox-gantt-today" style={{ left: timeline.dayToX(now + 0.5) }} />
            )}
            {showBars &&
                visibleRows.flatMap(({ task }, i) =>
                    (bars.byTask.get(task.id) ?? []).map((bar) => renderBar(bar, task, from + i)),
                )}
            <svg className="vox-gantt-links" width={timeline.width} height={bodyHeight} aria-hidden>
                {visibleLinks.map(({ link, path }) => (
                    <LinkView
                        key={link.id}
                        link={link}
                        path={path}
                        selected={selectedLink?.link.id === link.id}
                    />
                ))}
                {linkPreview && (
                    <g
                        className="vox-gantt-link vox-gantt-link--preview"
                        data-blocked={drag?.blocked || undefined}
                    >
                        <path className="vox-gantt-link-line" d={linkPreview.d} />
                        <path className="vox-gantt-link-head" d={linkPreview.head} />
                    </g>
                )}
            </svg>
            {selectedLink && can("linkDelete") && (
                <IconButton
                    className="vox-gantt-link-delete"
                    icon="close"
                    tabIndex={-1}
                    label={gantt.labels.delete}
                    style={{ left: selectedLink.path.middle.x, top: selectedLink.path.middle.y }}
                    onClick={() => void actions.deleteLink(selectedLink.link.id)}
                />
            )}
            {ghost}
        </div>
    )
}
