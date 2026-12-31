import { useState, type MouseEvent, type PointerEvent } from "react"
import { taskOf } from "../../engine/view"
import { trackPointer } from "../../hooks/trackPointer"
import { useGantt } from "../../hooks/useGantt"
import { readTarget } from "../../hooks/useTimelineDrag"
import { visibleRows } from "../../hooks/useViewport"
import { findDrop, type DropTarget } from "../../model/drop"
import type { GanttTask } from "../../types"
import { TaskRow } from "../molecules/TaskRow"

const CONTROLS = "button, input, select, textarea, a"

/** 行の中のボタンや入力欄、ホストが描いたリンクなどの上か。 */
const onControl = (e: MouseEvent): boolean =>
    e.target instanceof Element && e.target.closest(CONTROLS) !== null

/** 左の表の本体。 */
export const TaskTable = () => {
    const { view, getView, actions, props, viewport, scrollerRef, headRef, headRowId } = useGantt()
    const { layout, labels, columns } = view
    const [drag, setDrag] = useState<{ id: string; drop: DropTarget | null } | null>(null)

    const taskAt = (e: MouseEvent): GanttTask | undefined =>
        taskOf(view, readTarget(e.target, "task"))

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        const task = taskAt(e)
        if (e.button !== 0 || !task || !readTarget(e.target, "grip")) return
        const surface = e.currentTarget
        let drop: DropTarget | null = null
        trackPointer(e, {
            scroller: scrollerRef.current,
            inset: { left: 0, top: headRef.current?.offsetHeight ?? 0 },
            axis: "y",
            onMove: (_x, clientY) => {
                const now = getView()
                const y = clientY - surface.getBoundingClientRect().top
                drop = findDrop(now.tree, now.layout, task.id, y, (parentId) =>
                    actions.canEnter(task.id, parentId),
                )
                setDrag({ id: task.id, drop })
            },
            onEnd: ({ moved, cancelled }) => {
                setDrag(null)
                if (moved && !cancelled && drop) {
                    actions.moveTask(task.id, drop.targetId, drop.position)
                }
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
        const columnId = readTarget(e.target, "column")
        if (task && columnId && !onControl(e)) actions.startEditing(task.id, columnId)
    }

    const onContextMenu = (e: MouseEvent) => {
        const task = taskAt(e)
        // 入力欄とリンクの上では、ブラウザのメニューを出す。
        if (!task || (e.target instanceof Element && e.target.closest("input, textarea, a"))) return
        e.preventDefault()
        actions.select({ type: "task", id: task.id })
        actions.openMenu({ type: "task", task }, e.clientX, e.clientY)
    }

    const drop = drag?.drop
    return (
        <div
            className="vox-gantt-rows"
            role="treegrid"
            aria-label={labels.taskList}
            aria-rowcount={layout.rows.length + 1}
            aria-colcount={columns.length}
            data-dragging={drag !== null || undefined}
            onPointerDown={onPointerDown}
            onClick={onClick}
            onDoubleClick={onDoubleClick}
            onContextMenu={onContextMenu}
        >
            {/* 離れた場所にある見出しを、読み上げでは表の先頭に置く。 */}
            <div role="rowgroup" aria-owns={headRowId} />
            {/* 入力中の行は、画面の外へ出ても消さない。消すと、書きかけの文字が失われる。 */}
            {visibleRows(layout, viewport, view.state.editing?.taskId).map((row) => {
                const { id } = row.node.task
                return (
                    <TaskRow
                        key={id}
                        row={row}
                        last={row.index === layout.rows.length - 1}
                        dragging={drag?.id === id}
                        dropInside={drop?.position === "inside" && drop.targetId === id}
                    />
                )
            })}
            {drop && drop.position !== "inside" && (
                <div
                    className="vox-gantt-drop-line"
                    style={{
                        top: drop.y,
                        left: `calc(16px + var(--_indent) * ${drop.depth})`,
                    }}
                />
            )}
        </div>
    )
}
