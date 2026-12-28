import type { ReactNode } from "react"
import type { ResolvedColumn } from "../../engine/columns"
import { useGantt } from "../../hooks/useGantt"
import type { Row } from "../../model/layout"
import { IconButton } from "../atoms/Button"
import { Icon } from "../atoms/Icon"
import { InlineEditor } from "./InlineEditor"

type Props = { row: Row; dragging: boolean; dropInside: boolean }

/** 最初の列は余った幅を受け取り、残りは決まった幅にする。 */
export const columnFlex = (column: ResolvedColumn, index: number): string =>
    `${index === 0 ? "1 1" : "0 0"} ${column.width}px`

/** 左の表の 1 行。クリックやドラッグは親がまとめて受け取る。 */
export const TaskRow = ({ row, dragging, dropInside }: Props) => {
    const { view, actions, props, refocus } = useGantt()
    const { labels, columns, selection, can } = view
    const { editing } = view.state
    const { task, depth, childIds, parentId } = row.node
    const hasChildren = childIds.length > 0
    const collapsed = view.collapsed.has(task.id)
    const context = view.columnContext(row.node)
    const movable = can("taskMove", { task })
    const parent = parentId === null ? undefined : view.tree.byId.get(parentId)?.task
    const hasMenu = !props.readOnly || props.menuItems !== undefined

    const renderContent = (column: ResolvedColumn): ReactNode => {
        const text = column.value?.(context) ?? ""
        if (editing?.taskId === task.id && editing.columnId === column.id) {
            return (
                <InlineEditor
                    label={typeof column.header === "string" ? column.header : column.id}
                    initial={String(text)}
                    onSubmit={actions.submitEditing}
                    onCancel={actions.cancelEditing}
                    onError={actions.notify}
                    onDone={refocus}
                />
            )
        }
        if (column.render) return column.render(context)
        return (
            <span className="vox-gantt-cell-text" title={String(text) || undefined}>
                {text}
            </span>
        )
    }

    /** 最初の列の頭に付ける、つかみ・字下げ・開閉。 */
    const lead = (
        <>
            <span
                className="vox-gantt-grip"
                data-vox-grip={movable || undefined}
                title={movable ? labels.dragToMove : undefined}
            >
                {movable && <Icon name="grip" />}
            </span>
            <span
                className="vox-gantt-indent"
                style={{ width: `calc(var(--vox-indent, 16px) * ${depth})` }}
            />
            {hasChildren ? (
                <IconButton
                    className="vox-gantt-toggle"
                    icon="chevron"
                    tabIndex={-1}
                    label={collapsed ? labels.expand : labels.collapse}
                    data-open={!collapsed || undefined}
                    onClick={() => actions.toggleCollapse(task.id)}
                />
            ) : (
                <span className="vox-gantt-toggle" />
            )}
        </>
    )

    return (
        <div
            className={`vox-gantt-row ${task.className ?? ""}`.trimEnd()}
            role="row"
            aria-level={depth + 1}
            aria-rowindex={row.index + 1}
            aria-expanded={hasChildren ? !collapsed : undefined}
            aria-selected={selection?.type === "task" && selection.id === task.id}
            style={{ top: row.top, height: row.height }}
            data-vox-task={task.id}
            data-depth={depth}
            data-parent={hasChildren || undefined}
            data-dragging={dragging || undefined}
            data-drop-inside={dropInside || undefined}
        >
            {columns.map((column, i) => (
                <div
                    key={column.id}
                    className="vox-gantt-cell"
                    role="gridcell"
                    data-vox-column={column.id}
                    data-align={column.align}
                    style={{ flex: columnFlex(column, i) }}
                >
                    {i === 0 && lead}
                    {renderContent(column)}
                    {i === 0 && hasMenu && (
                        <IconButton
                            className="vox-gantt-row-menu"
                            icon="more"
                            tabIndex={-1}
                            label={`${labels.menu}: ${task.name}`}
                            aria-haspopup="menu"
                            onClick={(e) => {
                                const box = e.currentTarget.getBoundingClientRect()
                                actions.select({ type: "task", id: task.id })
                                actions.openMenu({ type: "task", task }, box.left, box.bottom)
                            }}
                        />
                    )}
                </div>
            ))}
            {can("taskAdd", { task: parent }) && (
                <IconButton
                    className="vox-gantt-insert"
                    icon="plus"
                    tabIndex={-1}
                    label={labels.insertBelow}
                    onClick={() => actions.addTask({ targetId: task.id, position: "after" })}
                />
            )}
        </div>
    )
}
