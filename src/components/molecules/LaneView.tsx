import { useGantt } from "../../hooks/useGantt"
import { readRange } from "../../model/bars"
import { formatDay } from "../../model/dates"
import { rangeRect, type Row } from "../../model/layout"
import type { Column } from "../../model/timeline"

/** 日程の 1 行の背景（行の休み・子孫の期間・目安の枠）。days は日表示で見えている列。 */
export const LaneView = ({ row, days }: { row: Row; days: Column[] }) => {
    const { view, props } = useGantt()
    const { timeline, layout, ranges, selection, showBars } = view
    const { task } = row.node
    const { isTaskDayOff, showSummary = true } = props
    const range = ranges.get(task.id)
    const summary =
        showSummary && showBars && range && !range.own
            ? rangeRect(timeline, layout, row, range)
            : null

    return (
        <div
            className="vox-gantt-lane"
            data-selected={(selection?.type === "task" && selection.id === task.id) || undefined}
            style={{ top: row.top, height: row.height }}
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
            {view.guides.get(task.id)?.map((guide, i) => {
                const period = readRange(guide)
                const rect = period && rangeRect(timeline, layout, row, period)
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
