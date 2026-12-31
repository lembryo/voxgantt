import { useGantt } from "../../hooks/useGantt"
import { clamp } from "../../model/timeline"
import { IconButton } from "../atoms/Button"
import { columnStyle } from "../molecules/TaskRow"

/** 左の表の見出し。 */
export const TableHeader = () => {
    const { view, actions, props, columns, headRowId } = useGantt()
    const { data, labels, timeline, today, can } = view
    const editable = can("eventEdit") && props.components?.EventEditor !== null
    return (
        <>
            <div id={headRowId} className="vox-gantt-table-columns" role="row" aria-rowindex={1}>
                {columns.map((column, i) => (
                    <div
                        key={column.id}
                        className="vox-gantt-head-cell"
                        role="columnheader"
                        aria-colindex={i + 1}
                        data-vox-column={column.id}
                        style={columnStyle(column, i)}
                    >
                        {column.header}
                    </div>
                ))}
            </div>
            {data.events && (
                <div className="vox-gantt-events-label">
                    {labels.events}
                    {/* マス目の「+」はマウスでしか出ないので、キーと指のための入口をここに置く。 */}
                    {editable && (
                        <IconButton
                            icon="plus"
                            label={labels.addEvent}
                            onClick={() =>
                                actions.createEvent(clamp(today, timeline.start, timeline.end))
                            }
                        />
                    )}
                </div>
            )}
        </>
    )
}
