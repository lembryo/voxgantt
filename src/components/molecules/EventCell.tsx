import type { MouseEvent } from "react"
import { useGantt } from "../../hooks/useGantt"
import { readableText } from "../../model/color"
import { parseDay } from "../../model/dates"
import type { Column } from "../../model/timeline"
import type { GanttEvent } from "../../types"
import { IconButton } from "../atoms/Button"

type Props = { column: Column; events: GanttEvent[]; editable: boolean }

/** イベントの行の 1 マス。1 件だけ見せ、残りは「+N」から選ぶ。 */
export const EventCell = ({ column, events, editable }: Props) => {
    const { view, actions } = useGantt()
    const { format, labels, timeline } = view
    const [first] = events
    const dayOf = (event: GanttEvent) => parseDay(event.date) as number

    const showAll = (e: MouseEvent<HTMLButtonElement>) => {
        const box = e.currentTarget.getBoundingClientRect()
        const items = events.map((event) => ({
            id: event.id,
            label: `${format.short(dayOf(event))} ${event.title}`,
            onSelect: () => actions.openEvent(event),
        }))
        actions.showMenu(items, box.left, box.bottom)
    }

    return (
        <div
            className="vox-gantt-event-cell"
            style={{ left: column.index * timeline.columnWidth, width: timeline.columnWidth }}
        >
            {first && (
                <button
                    type="button"
                    className={`vox-gantt-event ${first.className ?? ""}`.trimEnd()}
                    style={
                        first.color
                            ? { background: first.color, color: readableText(first.color) }
                            : undefined
                    }
                    title={`${format.full(dayOf(first))} / ${first.title}`}
                    data-vox-event={first.id}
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
                    onClick={showAll}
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
