import { useGanttContext } from "../../state/context"

/** 左の表の見出し。 */
export const TableHeader = () => {
    const { columns, data, labels } = useGanttContext()
    return (
        <>
            <div className="vox-gantt-table-columns">
                {columns.map((column, i) => (
                    <div
                        key={column.id}
                        className="vox-gantt-head-cell"
                        data-vox-column={column.id}
                        style={{
                            flex: i === 0 ? `1 1 ${column.width}px` : `0 0 ${column.width}px`,
                        }}
                    >
                        {column.header}
                    </div>
                ))}
            </div>
            {data.events && <div className="vox-gantt-events-label">{labels.events}</div>}
        </>
    )
}
