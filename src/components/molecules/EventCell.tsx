import { parseDay } from "../../core/dates"
import type { TimelineColumn } from "../../core/timeline"
import { useGanttContext } from "../../state/context"
import type { GanttEvent } from "../../types"
import { IconButton } from "../atoms/Button"

type Props = { column: TimelineColumn; events: GanttEvent[]; editable: boolean }

/** 行事の行の 1 マス。1 件だけ見せ、残りは「+N」から選ぶ。 */
export const EventCell = ({ column, events, editable }: Props) => {
    const { actions, format, labels, timeline } = useGanttContext()
    const [first] = events
    const dayOf = (event: GanttEvent) => parseDay(event.date) as number
    return (
        <div
            className="vox-gantt-event-cell"
            style={{ left: column.index * timeline.columnWidth, width: timeline.columnWidth }}
        >
            {first && (
                <button
                    type="button"
                    className={`vox-gantt-event ${first.className ?? ""}`.trimEnd()}
                    style={first.color ? { background: first.color } : undefined}
                    title={`${format.full(dayOf(first))} / ${first.title}`}
                    onClick={() => actions.openEvent(first)}
                >
                    {first.title}
                </button>
            )}
            {events.length > 1 && (
                <button
                    type="button"
                    className="vox-gantt-event-more"
                    aria-haspopup="menu"
                    title={events.map((event) => event.title).join("\n")}
                    onClick={(e) => {
                        const box = e.currentTarget.getBoundingClientRect()
                        const items = events.map((event) => ({
                            id: event.id,
                            label: `${format.short(dayOf(event))} ${event.title}`,
                            onSelect: () => actions.openEvent(event),
                        }))
                        actions.showMenu(items, box.left, box.bottom)
                    }}
                >
                    +{events.length - 1}
                </button>
            )}
            {editable && (
                <IconButton
                    className="vox-gantt-event-add"
                    icon="plus"
                    tabIndex={-1}
                    label={`${labels.addEvent}: ${format.full(column.start)}`}
                    onClick={() => actions.createEvent(column.start)}
                />
            )}
        </div>
    )
}
