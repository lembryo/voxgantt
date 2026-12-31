import { useMemo, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react"
import { describeBar, isLocked, linkTarget, taskOf } from "../../engine/view"
import { useGantt } from "../../hooks/useGantt"
import { readTarget, useTimelineDrag } from "../../hooks/useTimelineDrag"
import { visibleColumns, visibleRows } from "../../hooks/useViewport"
import { barRange, type PlacedBar } from "../../model/bars"
import { formatDay } from "../../model/dates"
import { barRect, crowdedSides, rangeRect, type BarRect, type Row } from "../../model/layout"
import { linkPath, linkSides, linkTypeOf, type Side } from "../../model/links"
import { clamp, type DayRange } from "../../model/timeline"
import type { GanttBar } from "../../types"
import { IconButton } from "../atoms/Button"
import { BarView } from "../molecules/BarView"
import { LaneView } from "../molecules/LaneView"
import { LinkPreview, LinkView } from "../molecules/LinkView"

type Cell = { row: Row; day: number }

const NEW_BAR: GanttBar = { id: "", taskId: "", start: "" }

const SIDES: Side[] = ["start", "end"]

/** 見本の中に日付が収まらない幅(px)。これより狭ければ、日付を上に出す。 */
const NARROW_GHOST = 100

/** 日程の本体（マス目・バー・矢印）。 */
export const TimelineBody = () => {
    const { view, actions, props, viewport } = useGantt()
    const { timeline, layout, bars, data, mode, can, selection, showBars, today } = view
    const { copied, linking } = view.state
    const { columnWidth } = timeline
    const { preview, onPointerDown } = useTimelineDrag()
    /** コピーモードで、貼り付け先として指しているマス。 */
    const [hover, setHover] = useState<Cell | null>(null)

    const rows = visibleRows(layout, viewport)
    const days = timeline.scale === "day" ? visibleColumns(timeline, viewport) : []

    // --- 矢印 ---
    const links = useMemo(() => {
        if (!showBars) return []
        return (data.links ?? []).flatMap((link) => {
            const from = bars.byId.get(link.from)
            const to = bars.byId.get(link.to)
            const a = from && barRect(timeline, layout, from)
            const b = to && barRect(timeline, layout, to)
            return a && b ? [{ link, path: linkPath(a, b, link.type) }] : []
        })
    }, [showBars, data.links, bars, timeline, layout])
    const visibleLinks = links.filter(({ path: { bounds } }) => {
        const { x, y, width, height } = bounds
        return (
            x <= viewport.right &&
            x + width >= viewport.left &&
            y <= viewport.bottom &&
            y + height >= viewport.top
        )
    })
    const selectedLink =
        selection?.type === "link" ? links.find(({ link }) => link.id === selection.id) : undefined

    // --- 位置から対象を求める ---
    const cellAt = (e: MouseEvent<HTMLDivElement>): Cell | null => {
        const box = e.currentTarget.getBoundingClientRect()
        const row = layout.at(e.clientY - box.top)
        if (!row) return null
        const x = e.clientX - box.left
        const day =
            view.snap === "column" ? timeline.columnAt(x).start : Math.floor(timeline.dayAt(x))
        return { row, day: clamp(day, timeline.start, timeline.end) }
    }

    const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
        const barId = readTarget(e.target, "bar")
        const cell = cellAt(e)
        if (barId !== undefined) {
            actions.openBar(barId)
            return
        }
        if (!cell || readTarget(e.target, "link") !== undefined) return
        const { id } = cell.row.node.task
        if (mode === "copy" && copied) actions.pasteBar(copied, id, cell.day)
        if (mode === "select") {
            const { start, end } = timeline.columnAt(timeline.xOf(cell.day))
            actions.createBar(id, { start, end })
        }
    }

    const onContextMenu = (e: MouseEvent<HTMLDivElement>) => {
        e.preventDefault()
        const { clientX: x, clientY: y } = e
        const bar = bars.byId.get(readTarget(e.target, "bar") ?? "")?.bar
        const barTask = taskOf(view, bar?.taskId)
        const linkId = readTarget(e.target, "link")
        const link = data.links?.find(({ id }) => id === linkId)
        const cell = cellAt(e)
        if (bar && barTask) {
            actions.select({ type: "bar", id: bar.id })
            actions.openMenu({ type: "bar", bar, task: barTask }, x, y)
        } else if (link) {
            actions.select({ type: "link", id: link.id })
            actions.openMenu({ type: "link", link }, x, y)
        } else if (cell) {
            const { task } = cell.row.node
            actions.select({ type: "task", id: task.id })
            actions.openMenu({ type: "cell", task, date: formatDay(cell.day) }, x, y)
        }
    }

    const pasting = mode === "copy" ? copied : null
    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!pasting) return
        const cell = readTarget(e.target, "bar") === undefined ? cellAt(e) : null
        if (cell?.row !== hover?.row || cell?.day !== hover?.day) setHover(cell)
    }

    // --- 見本（ドラッグ中と、貼り付け先） ---
    const renderGhost = (
        bar: GanttBar,
        range: DayRange,
        row: Row,
        blocked: boolean,
        lane?: number,
    ) => {
        const rect = rangeRect(timeline, layout, row, range, lane, bar.milestone)
        if (!rect) return null
        const dates = view.format.range(range.start, range.end)
        return (
            <BarView
                bar={bar}
                task={row.node.task}
                label={dates}
                caption={rect.width < NARROW_GHOST && !bar.milestone ? dates : undefined}
                rect={rect}
                ghost={blocked ? "blocked" : "ok"}
                Content={props.components?.BarContent}
            />
        )
    }

    const renderPlacePreview = () => {
        if (preview?.type === "place") {
            const { source, copy, range, row, blocked } = preview
            // 同じ行で動かす間は、重なりの段も保つ。
            const sameRow = source && !copy && source.bar.taskId === row.node.task.id
            const lane = sameRow ? source.lane : undefined
            return renderGhost(source?.bar ?? NEW_BAR, range, row, blocked, lane)
        }
        const length = pasting && hover && !preview ? barRange(pasting) : null
        if (!length || !pasting || !hover || !showBars) return null
        const { id } = hover.row.node.task
        const range = { start: hover.day, end: hover.day + length.end - length.start }
        const blocked = !actions.canPaste(id, pasting) || actions.overlapError(id, range) !== null
        return renderGhost(pasting, range, hover.row, blocked)
    }

    const renderLinkPreview = () => {
        if (preview?.type !== "link") return null
        const { source, side, target, linkType, point, blocked } = preview
        const from = barRect(timeline, layout, source)
        const snapped = target && linkType ? barRect(timeline, layout, target) : null
        if (!from) return null
        const to = snapped ?? { ...point, width: 0, height: 0 }
        const type = (snapped && linkType) ?? linkTypeOf(side, "start")
        return <LinkPreview path={linkPath(from, to, type)} blocked={blocked} />
    }

    // --- バー ---
    const linkedTo = preview?.type === "link" ? preview.target?.bar.id : undefined
    const moving = preview?.type === "place" && !preview.copy ? preview.source?.bar.id : undefined

    const dots = SIDES.filter((side) =>
        view.linkTypes.some((type) => linkSides(type).from === side),
    )

    const renderBars = (row: Row) => {
        const group = bars.byTask.get(row.node.task.id)?.bars ?? []
        const items = group.map((placed) => ({ placed, rect: barRect(timeline, layout, placed) }))
        const crowded = crowdedSides(items)
        return items.map(({ placed, rect }) =>
            renderBar(placed, row, rect, crowded.get(placed.bar.id)),
        )
    }

    const renderBar = ({ bar }: PlacedBar, row: Row, rect: BarRect | null, crowded?: Side[]) => {
        const { task } = row.node
        if (!rect || rect.x + rect.width < viewport.left || rect.x > viewport.right) return null
        const target = { task, bar }
        return (
            <BarView
                key={bar.id}
                bar={bar}
                task={task}
                rect={rect}
                label={view.barLabel(bar)}
                description={describeBar(view, bar)}
                selected={selection?.type === "bar" && selection.id === bar.id}
                dimmed={moving === bar.id}
                copied={copied?.id === bar.id || linking === bar.id}
                locked={isLocked(view, task, bar)}
                target={linkedTo === bar.id ? (preview?.blocked ? "blocked" : "ok") : undefined}
                movable={can("barMove", target)}
                resizable={mode === "select" && !bar.milestone && can("barResize", target)}
                dots={mode !== "copy" && can("linkCreate", target) ? dots : undefined}
                crowded={crowded}
                Content={props.components?.BarContent}
            />
        )
    }

    const style = {
        width: timeline.width,
        height: layout.height,
        "--_column-width": `${columnWidth}px`,
    } as CSSProperties
    return (
        <div
            className="vox-gantt-timeline"
            role="group"
            aria-label={view.labels.timeline}
            data-mode={mode}
            data-dragging={preview?.type}
            style={style}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHover(null)}
            onDoubleClick={onDoubleClick}
            onContextMenu={onContextMenu}
        >
            {days.map(({ index, start }) => {
                const kind = view.dayKind(start)
                return (
                    kind && (
                        <div
                            key={index}
                            className="vox-gantt-day-off"
                            data-day={kind}
                            style={{ left: index * columnWidth, width: columnWidth }}
                        />
                    )
                )
            })}
            {rows.map((row) => (
                <LaneView key={row.node.task.id} row={row} days={days} />
            ))}
            {props.showToday !== false && today >= timeline.start && today <= timeline.end && (
                <div className="vox-gantt-today" style={{ left: timeline.xOf(today + 0.5) }} />
            )}
            {showBars && rows.flatMap(renderBars)}
            <svg
                className="vox-gantt-links"
                width={timeline.width}
                height={layout.height}
                aria-hidden
            >
                {visibleLinks.map(({ link, path }) => (
                    <LinkView
                        key={link.id}
                        link={link}
                        path={path}
                        selected={selectedLink?.link.id === link.id}
                    />
                ))}
                {renderLinkPreview()}
            </svg>
            {selectedLink && can("linkDelete", linkTarget(view, selectedLink.link)) && (
                <IconButton
                    className="vox-gantt-link-delete"
                    icon="close"
                    tabIndex={-1}
                    label={view.labels.delete}
                    style={{ left: selectedLink.path.middle.x, top: selectedLink.path.middle.y }}
                    // 下の日程に伝えると、押しただけで選択が外れてボタンが消える。
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onClick={() => void actions.deleteLink(selectedLink.link.id)}
                    onContextMenu={(e) => {
                        // 矢印の真ん中に重なるので、矢印の上と同じメニューを出す。
                        e.preventDefault()
                        e.stopPropagation()
                        const { link } = selectedLink
                        actions.openMenu({ type: "link", link }, e.clientX, e.clientY)
                    }}
                />
            )}
            {renderPlacePreview()}
        </div>
    )
}
