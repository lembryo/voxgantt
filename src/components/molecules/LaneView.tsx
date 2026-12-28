import { rangeRect, readRange } from "../../core/bars"
import { formatDay } from "../../core/dates"
import type { TimelineColumn } from "../../core/timeline"
import { useGanttContext } from "../../state/context"
import type { GanttGuide, GanttTask } from "../../types"

type Props = {
    task: GanttTask
    row: number
    guides: GanttGuide[] | undefined
    /** 日表示で見えている列。ほかの目盛りでは空。 */
    days: TimelineColumn[]
}

/** 日程の 1 行の背景（行の休み・子孫の期間・目安の枠）。 */
export const LaneView = ({ task, row, guides, days }: Props) => {
    const { timeline, size, ranges, props, showBars, selection } = useGanttContext()
    const { rowHeight } = size
    const { isTaskDayOff } = props
    const range = ranges.get(task.id)
    const summary =
        props.showSummary !== false && showBars && range && !range.own
            ? rangeRect(timeline, range, 0, size)
            : null

    return (
        <div
            className="vox-gantt-lane"
            data-selected={(selection?.type === "task" && selection.id === task.id) || undefined}
            style={{ top: row * rowHeight, height: rowHeight }}
        >
            {isTaskDayOff &&
                days
                    .filter((column) => isTaskDayOff(formatDay(column.start), task))
                    .map((column) => (
                        <div
                            key={column.index}
                            className="vox-gantt-task-day-off"
                            style={{
                                left: column.index * timeline.columnWidth,
                                width: timeline.columnWidth,
                            }}
                        />
                    ))}
            {summary && (
                <div
                    className="vox-gantt-summary"
                    style={{ left: summary.x, width: summary.width, color: task.color }}
                />
            )}
            {guides?.map((guide, i) => {
                const period = readRange(guide)
                const rect = period && rangeRect(timeline, period, 0, size)
                return (
                    rect && (
                        <div
                            key={guide.id ?? i}
                            className={`vox-gantt-guide ${guide.className ?? ""}`.trimEnd()}
                            title={guide.label}
                            style={{ left: rect.x, width: rect.width, color: guide.color }}
                        >
                            {guide.label && <span>{guide.label}</span>}
                        </div>
                    )
                )
            })}
        </div>
    )
}
