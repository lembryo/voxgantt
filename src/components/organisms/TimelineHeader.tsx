import { useMemo } from "react"
import { useGantt } from "../../hooks/useGantt"
import { visibleColumns } from "../../hooks/useViewport"
import { parseDay } from "../../model/dates"
import type { Column } from "../../model/timeline"
import type { GanttEvent } from "../../types"
import { EventCell } from "../molecules/EventCell"

/** 日付の見出しと、イベントの行。 */
export const TimelineHeader = () => {
    const { view, props, viewport, tableWidth } = useGantt()
    const { timeline, format, data, labels, today, can } = view
    const { columnWidth, scale } = timeline
    const columns = visibleColumns(timeline, viewport)

    const eventsByColumn = useMemo(() => {
        const groups = new Map<number, GanttEvent[]>()
        for (const event of data.events ?? []) {
            const day = parseDay(event.date)
            if (day === null || day < timeline.start || day > timeline.end) continue
            const { index } = timeline.columnAt(timeline.xOf(day + 0.5))
            const group = groups.get(index)
            if (group) group.push(event)
            else groups.set(index, [event])
        }
        // 1 列に何日も入る目盛りでも、早い日から並べる。
        const dayOf = ({ date }: GanttEvent) => parseDay(date) ?? 0
        for (const group of groups.values()) group.sort((a, b) => dayOf(a) - dayOf(b))
        return groups
    }, [data.events, timeline])

    const columnTitle = ({ start, end }: Column): string => {
        if (scale !== "day") return `${format.full(start)} – ${format.full(end)}`
        const holiday = view.holidayName(start)
        return holiday ? `${format.full(start)} / ${holiday}` : format.full(start)
    }

    // 1 か月が 1 列のときは、日付の代わりに月の名前を出す。
    const monthly = scale === "month" && props.columnsPerMonth === 1
    const editable = can("eventEdit") && props.components?.EventEditor !== null

    return (
        <>
            {timeline.tiers.map(({ unit, groups }) => (
                <div key={unit} className="vox-gantt-tier">
                    {groups.map((group) => {
                        const left = group.from * columnWidth
                        const width = (group.to - group.from + 1) * columnWidth
                        if (left > viewport.right || left + width < viewport.left) return null
                        return (
                            <div
                                key={group.from}
                                className="vox-gantt-tier-cell"
                                style={{ left, width }}
                            >
                                {/* 横に長い区間でも、見えている側に名前を残す。 */}
                                <span style={{ left: tableWidth }}>
                                    {format.tier(unit, group.day)}
                                </span>
                            </div>
                        )
                    })}
                </div>
            ))}
            <div className="vox-gantt-days" data-scale={scale}>
                {columns.map((column) => (
                    <div
                        key={column.index}
                        className="vox-gantt-day"
                        style={{ left: column.index * columnWidth, width: columnWidth }}
                        title={columnTitle(column)}
                        data-day={scale === "day" ? view.dayKind(column.start) : undefined}
                        data-today={(column.start <= today && today <= column.end) || undefined}
                    >
                        <span>
                            {monthly ? format.month(column.start) : format.date(column.start)}
                        </span>
                        {scale === "day" && (
                            <span className="vox-gantt-weekday">
                                {format.weekday(column.start)}
                            </span>
                        )}
                    </div>
                ))}
            </div>
            {data.events && (
                <div className="vox-gantt-events" role="group" aria-label={labels.events}>
                    {columns.map((column) => {
                        const events = eventsByColumn.get(column.index) ?? []
                        if (events.length === 0 && !editable) return null
                        return (
                            <EventCell
                                key={column.index}
                                column={column}
                                events={events}
                                editable={editable}
                            />
                        )
                    })}
                </div>
            )}
        </>
    )
}
