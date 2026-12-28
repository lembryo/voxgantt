import { weekdayOf } from "../core/dates"
import type { GanttBar, GanttTask } from "../types"
import { formatDayCount } from "./columns"
import type { GanttState } from "./types"

/** 期間の文字が入りきる幅(px)。これより狭いバーには出さない。 */
const PERIOD_WIDTH = 72

/** バーの中に出す文字。 */
export const barLabel = (s: GanttState, bar: GanttBar, task: GanttTask, width: number): string => {
    if (s.props.barLabel) return s.props.barLabel(bar, task)
    if (bar.label !== undefined) return bar.label
    if (width < PERIOD_WIDTH) return ""
    const range = s.bars.byId.get(bar.id)
    return range && !bar.milestone ? s.format.range(range.start, range.end) : ""
}

/** バーの説明（吹き出し・読み上げ・状態表示）。 */
export const describeBar = (s: GanttState, id: string): string => {
    const placed = s.bars.byId.get(id)
    if (!placed) return ""
    const { bar, start, end } = placed
    const count = formatDayCount(s.labels, end - start + 1)
    const period =
        start === end
            ? s.format.full(start)
            : `${s.format.full(start)} – ${s.format.full(end)} (${count})`
    return [
        s.tree.byId.get(bar.taskId)?.task.name,
        bar.label,
        period,
        bar.progress === undefined ? "" : `${bar.progress}%`,
        bar.note,
    ]
        .filter(Boolean)
        .join(" / ")
}

/** 日の色分け。土曜だけは、休日と別の色にする。 */
export const dayKind = (
    { holidays, weekend }: Pick<GanttState, "holidays" | "weekend">,
    day: number,
): "holiday" | "saturday" | undefined => {
    if (holidays.has(day)) return "holiday"
    const weekday = weekdayOf(day)
    if (!weekend.has(weekday)) return undefined
    return weekday === 6 ? "saturday" : "holiday"
}
