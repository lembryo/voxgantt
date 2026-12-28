import { memo } from "react"
import type { TaskNode } from "../../core/tree"
import type { GanttActions } from "../../state/actions"
import type { ResolvedColumn } from "../../state/types"
import type { ColumnContext, GanttLabels } from "../../types"
import { IconButton } from "../atoms/Button"
import { Icon } from "../atoms/Icon"
import { InlineEditor } from "./InlineEditor"

type Props = {
    node: TaskNode
    index: number
    ctx: ColumnContext
    columns: ResolvedColumn[]
    rowHeight: number
    labels: GanttLabels
    selected: boolean
    collapsed: boolean
    dragging: boolean
    dropInside: boolean
    movable: boolean
    insertable: boolean
    hasMenu: boolean
    editingColumn: string | null
    actions: GanttActions
    onEditEnd: (refocus: boolean) => void
}

const equal = (a: Props, b: Props): boolean =>
    (Object.keys(a) as (keyof Props)[]).every((key) => {
        if (key === "onEditEnd") return true
        if (key !== "ctx") return Object.is(a[key], b[key])
        return (
            a.ctx.start === b.ctx.start &&
            a.ctx.end === b.ctx.end &&
            a.ctx.bars.length === b.ctx.bars.length &&
            a.ctx.bars.every((bar, i) => bar === b.ctx.bars[i])
        )
    })

/** 左の表の 1 行。クリックやドラッグは親がまとめて受け取る。 */
export const TaskRow = memo((props: Props) => {
    const { node, ctx, columns, labels, actions, editingColumn } = props
    const { task } = node
    const hasChildren = node.childIds.length > 0
    return (
        <div
            className={`vox-gantt-row ${task.className ?? ""}`.trimEnd()}
            role="row"
            aria-level={node.depth + 1}
            aria-rowindex={props.index + 1}
            aria-expanded={hasChildren ? !props.collapsed : undefined}
            aria-selected={props.selected}
            style={{ top: props.index * props.rowHeight, height: props.rowHeight }}
            data-vox-task={task.id}
            data-depth={node.depth}
            data-parent={hasChildren || undefined}
            data-dragging={props.dragging || undefined}
            data-drop-inside={props.dropInside || undefined}
        >
            {columns.map((column, i) => {
                const text = column.value(ctx)
                return (
                    <div
                        key={column.id}
                        className="vox-gantt-cell"
                        role="gridcell"
                        data-vox-column={column.id}
                        data-align={column.align}
                        style={{
                            flex: i === 0 ? `1 1 ${column.width}px` : `0 0 ${column.width}px`,
                        }}
                    >
                        {i === 0 && (
                            <>
                                <span
                                    className="vox-gantt-grip"
                                    data-vox-grip={props.movable || undefined}
                                    title={props.movable ? labels.dragToMove : undefined}
                                >
                                    {props.movable && <Icon name="grip" />}
                                </span>
                                <span
                                    className="vox-gantt-indent"
                                    style={{
                                        width: `calc(var(--vox-indent) * ${node.depth})`,
                                    }}
                                />
                                {hasChildren ? (
                                    <IconButton
                                        className="vox-gantt-toggle"
                                        icon="chevron"
                                        tabIndex={-1}
                                        label={props.collapsed ? labels.expand : labels.collapse}
                                        data-open={!props.collapsed || undefined}
                                        onClick={() => actions.toggleCollapse(task.id)}
                                    />
                                ) : (
                                    <span className="vox-gantt-toggle" />
                                )}
                            </>
                        )}
                        {editingColumn === column.id ? (
                            <InlineEditor
                                label={
                                    typeof column.header === "string" ? column.header : column.id
                                }
                                initial={String(text ?? "")}
                                onCommit={(value) => actions.commitCell(task.id, column.id, value)}
                                onError={actions.notify}
                                onClose={props.onEditEnd}
                            />
                        ) : column.render ? (
                            column.render(ctx)
                        ) : (
                            <span
                                className="vox-gantt-cell-text"
                                title={text == null ? undefined : String(text)}
                            >
                                {text}
                            </span>
                        )}
                        {i === 0 && props.hasMenu && editingColumn !== column.id && (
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
                )
            })}
            {props.insertable && (
                <IconButton
                    className="vox-gantt-insert"
                    icon="plus"
                    tabIndex={-1}
                    label={labels.insertBelow}
                    onClick={() => actions.insertBelow(task.id)}
                />
            )}
        </div>
    )
}, equal)
TaskRow.displayName = "TaskRow"
