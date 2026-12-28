import { useMemo } from "react"
import { parseDay } from "../../core/dates"
import type { HeaderTier, TimelineColumn } from "../../core/timeline"
import type { Viewport } from "../../hooks/useViewport"
import { useGanttContext } from "../../state/context"
import { dayKind } from "../../state/describe"
import type { GanttEvent } from "../../types"
import { EventCell } from "../molecules/EventCell"

type Props = { viewport: Viewport; tableWidth: number }

/** 日付の見出しと、行事の行。 */
export const TimelineHeader = ({ viewport, tableWidth }: Props) => {
    const gantt = useGanttContext()
    const { timeline, format, data, holidays, labels, today } = gantt
    const { columnWidth, scale } = timeline
    const visible = timeline.columns.slice(
        Math.max(0, Math.floor(viewport.left / columnWidth)),
        Math.max(0, Math.ceil(viewport.right / columnWidth)),
    )

    const eventsByColumn = useMemo(() => {
        const map = new Map<number, GanttEvent[]>()
        for (const event of data.events ?? []) {
            const day = parseDay(event.date)
            if (day === null || day < timeline.start || day > timeline.end) continue
            const { index } = timeline.columnAt(timeline.dayToX(day + 0.5))
            const list = map.get(index)
            if (list) list.push(event)
            else map.set(index, [event])
        }
        return map
    }, [data.events, timeline])

    const tierLabel = ({ unit }: HeaderTier, day: number): string => {
        if (unit === "year") return format.year(day)
        return unit === "month" ? format.month(day) : format.yearMonth(day)
    }

    const columnTitle = ({ start, end }: TimelineColumn): string => {
        if (scale !== "day") return `${format.full(start)} – ${format.full(end)}`
        const holiday = holidays.get(start)
        return holiday ? `${format.full(start)} / ${holiday}` : format.full(start)
    }

    // 1 か月 1 列のときは、日付の代わりに月の名前を出す。
    const monthly = scale === "month" && gantt.props.columnsPerMonth === 1
    const editable = gantt.can("eventEdit") && gantt.components.EventEditor !== null

    return (
        <>
            {timeline.tiers.map((tier) => (
                <div key={tier.unit} className="vox-gantt-tier">
                    {tier.groups.map((group) => {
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
                                <span style={{ left: tableWidth + 8 }}>
                                    {tierLabel(tier, group.day)}
                                </span>
                            </div>
                        )
                    })}
                </div>
            ))}
            <div className="vox-gantt-days" data-scale={scale}>
                {visible.map((column) => (
                    <div
                        key={column.index}
                        className="vox-gantt-day"
                        style={{ left: column.index * columnWidth, width: columnWidth }}
                        title={columnTitle(column)}
                        data-day={scale === "day" ? dayKind(gantt, column.start) : undefined}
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
                    {visible.map((column) => {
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
