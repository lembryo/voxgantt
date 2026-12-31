import type { CSSProperties, ReactNode } from "react"
import { firstColumnWidth, type ResolvedColumn } from "../../engine/columns"
import { hasTaskMenu } from "../../engine/menu"
import { isLocked } from "../../engine/view"
import { useGantt } from "../../hooks/useGantt"
import type { Row } from "../../model/layout"
import { IconButton } from "../atoms/Button"
import { Icon } from "../atoms/Icon"
import { InlineEditor } from "./InlineEditor"

type Props = {
    row: Row
    /** いちばん下の行か。 */
    last: boolean
    dragging: boolean
    dropInside: boolean
}

/** 最初の列は余った幅を受け取り、残りは決まった幅にする。 */
export const columnStyle = (column: ResolvedColumn, index: number): CSSProperties =>
    index === 0
        ? {
              flex: `1 1 ${column.width}px`,
              minWidth: `min(${firstColumnWidth(column)}px, var(--_table-width))`,
          }
        : { flex: `0 0 ${column.width}px` }

/** 左の表の 1 行。クリックやドラッグは親がまとめて受け取る。 */
export const TaskRow = ({ row, last, dragging, dropInside }: Props) => {
    const { view, actions, columns, refocus } = useGantt()
    const { labels, selection, can } = view
    const { editing } = view.state
    const { task, depth, childIds, parentId } = row.node
    const hasChildren = childIds.length > 0
    const collapsed = view.collapsed.has(task.id)
    const context = view.columnContext(row.node)
    const movable = can("taskMove", { task })
    const locked = isLocked(view, task)
    const parent = parentId === null ? undefined : view.tree.byId.get(parentId)?.task
    // 「+」は押したすき間に足す。開いた親のすぐ下のすき間は、最初の子の前にあたる。
    const firstChildId = collapsed ? undefined : childIds[0]
    const below = firstChildId
        ? { targetId: firstChildId, position: "before" as const }
        : { targetId: task.id, position: "after" as const }
    const hasMenu = hasTaskMenu(view, task)

    const renderContent = (column: ResolvedColumn): ReactNode => {
        const text = column.value?.(context) ?? ""
        if (editing?.taskId === task.id && editing.columnId === column.id) {
            return (
                <InlineEditor
                    label={typeof column.header === "string" ? column.header : column.id}
                    initial={String(text)}
                    onSubmit={actions.submitEditing}
                    onCancel={actions.cancelEditing}
                    onDone={refocus}
                    onNext={() => actions.addTask({ targetId: task.id, position: "after" })}
                />
            )
        }
        if (column.render) return column.render(context)
        return (
            <span
                className="vox-gantt-cell-text"
                title={column.title?.(context) ?? (String(text) || undefined)}
            >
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
                data-locked={locked || undefined}
                title={movable ? labels.dragToMove : locked ? labels.locked : undefined}
                {...(locked && { role: "img", "aria-label": labels.locked })}
            >
                {movable && <Icon name="grip" />}
                {locked && <Icon name="lock" />}
            </span>
            <span
                className="vox-gantt-indent"
                style={{ width: `calc(var(--_indent) * ${depth})` }}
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
            aria-rowindex={row.index + 2}
            aria-expanded={hasChildren ? !collapsed : undefined}
            aria-selected={selection?.type === "task" && selection.id === task.id}
            style={{ top: row.top, height: row.height }}
            data-vox-task={task.id}
            data-depth={depth}
            data-parent={hasChildren || undefined}
            data-last={last || undefined}
            data-dragging={dragging || undefined}
            data-drop-inside={dropInside || undefined}
        >
            {columns.map((column, i) => (
                <div
                    key={column.id}
                    className="vox-gantt-cell"
                    role="gridcell"
                    aria-colindex={i + 1}
                    data-vox-column={column.id}
                    data-align={column.align}
                    style={columnStyle(column, i)}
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
            {can("taskAdd", { task: firstChildId ? task : parent }) && (
                <IconButton
                    className="vox-gantt-insert"
                    icon="plus"
                    tabIndex={-1}
                    label={labels.insertHere}
                    onClick={() => actions.addTask(below)}
                />
            )}
        </div>
    )
}
