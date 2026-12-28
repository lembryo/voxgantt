import { useGantt } from "../../hooks/useGantt"
import { columnFlex } from "../molecules/TaskRow"

/** 左の表の見出し。 */
export const TableHeader = () => {
    const { columns, data, labels } = useGantt().view
    return (
        <>
            <div className="vox-gantt-table-columns">
                {columns.map((column, i) => (
                    <div
                        key={column.id}
                        className="vox-gantt-head-cell"
                        data-vox-column={column.id}
                        style={{ flex: columnFlex(column, i) }}
                    >
                        {column.header}
                    </div>
                ))}
            </div>
            {data.events && <div className="vox-gantt-events-label">{labels.events}</div>}
        </>
    )
}
