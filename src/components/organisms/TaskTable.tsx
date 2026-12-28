import { useState, type MouseEvent, type PointerEvent, type RefObject } from "react"
import { findDrop, type DropTarget } from "../../core/drop"
import { trackPointer } from "../../hooks/trackPointer"
import type { Viewport } from "../../hooks/useViewport"
import { columnContext } from "../../state/columns"
import { useGanttContext } from "../../state/context"
import type { GanttTask } from "../../types"
import { TaskRow } from "../molecules/TaskRow"

type Props = {
    viewport: Viewport
    scrollerRef: RefObject<HTMLDivElement | null>
    headerRef: RefObject<HTMLDivElement | null>
    onRefocus: () => void
}

/** 左の表の本体。 */
export const TaskTable = ({ viewport, scrollerRef, headerRef, onRefocus }: Props) => {
    const gantt = useGanttContext()
    const { rows, tree, size, actions, props, labels, can, selection, editing } = gantt
    const { rowHeight } = size
    const [drag, setDrag] = useState<{ id: string; drop: DropTarget | null } | null>(null)

    const from = Math.max(0, Math.floor(viewport.top / rowHeight))
    const to = Math.min(rows.length, Math.ceil(viewport.bottom / rowHeight))

    const find = (e: MouseEvent, selector: string): HTMLElement | null =>
        e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null
    const taskAt = (e: MouseEvent): GanttTask | undefined => {
        const id = find(e, "[data-vox-task]")?.dataset.voxTask
        return id === undefined ? undefined : tree.byId.get(id)?.task
    }
    /** 行の中のボタンや入力欄、ホストが描いたリンクなど。 */
    const onControl = (e: MouseEvent) => find(e, "button, input, select, textarea, a") !== null

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        const task = taskAt(e)
        if (e.button !== 0 || !task || !find(e, "[data-vox-grip]")) return
        const surface = e.currentTarget
        let drop: DropTarget | null = null
        trackPointer(e, {
            scroller: scrollerRef.current,
            inset: { left: 0, top: headerRef.current?.offsetHeight ?? 0 },
            axis: "y",
            onMove: (_x, y) => {
                const offset = (y - surface.getBoundingClientRect().top) / rowHeight
                drop = findDrop(tree, rows, task.id, offset, props.taskMoveScope ?? "any")
                setDrag({ id: task.id, drop })
            },
            onEnd: ({ moved, cancelled }) => {
                setDrag(null)
                if (moved && !cancelled && drop) actions.dropTask(task.id, drop)
            },
        })
    }

    const onClick = (e: MouseEvent) => {
        const task = taskAt(e)
        if (!task || onControl(e)) return
        actions.select({ type: "task", id: task.id })
        props.onTaskClick?.(task)
    }

    const onDoubleClick = (e: MouseEvent) => {
        const task = taskAt(e)
        if (!task || onControl(e)) return
        const columnId = find(e, "[data-vox-column]")?.dataset.voxColumn
        const column = gantt.columns.find(({ id }) => id === columnId)
        if (column?.parse && can("taskEdit", task)) {
            gantt.setEditing({ taskId: task.id, columnId: column.id })
        }
    }

    const onContextMenu = (e: MouseEvent) => {
        const task = taskAt(e)
        if (!task || find(e, "input, textarea, a")) return
        e.preventDefault()
        actions.select({ type: "task", id: task.id })
        actions.openMenu({ type: "task", task }, e.clientX, e.clientY)
    }

    const onEditEnd = (refocus: boolean) => {
        gantt.setEditing(null)
        if (refocus) onRefocus()
    }

    const drop = drag?.drop
    return (
        <div
            className="vox-gantt-rows"
            role="treegrid"
            aria-label={labels.taskList}
            aria-rowcount={rows.length}
            aria-colcount={gantt.columns.length}
            data-dragging={drag !== null || undefined}
            onPointerDown={onPointerDown}
            onClick={onClick}
            onDoubleClick={onDoubleClick}
            onContextMenu={onContextMenu}
        >
            {rows.slice(from, to).map((node, i) => {
                const { task } = node
                return (
                    <TaskRow
                        key={task.id}
                        node={node}
                        index={from + i}
                        ctx={columnContext(gantt, node)}
                        columns={gantt.columns}
                        rowHeight={rowHeight}
                        labels={labels}
                        selected={selection?.type === "task" && selection.id === task.id}
                        collapsed={gantt.collapsed.has(task.id)}
                        dragging={drag?.id === task.id}
                        dropInside={drop?.position === "inside" && drop.targetId === task.id}
                        movable={can("taskMove", task)}
                        insertable={can("taskAdd")}
                        hasMenu={!props.readOnly || props.menuItems !== undefined}
                        editingColumn={editing?.taskId === task.id ? editing.columnId : null}
                        actions={actions}
                        onEditEnd={onEditEnd}
                    />
                )
            })}
            {drop && drop.position !== "inside" && (
                <div className="vox-gantt-drop-line" style={{ top: drop.line * rowHeight }} />
            )}
        </div>
    )
}
