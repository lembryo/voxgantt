import type { KeyboardEvent } from "react"
import { barRange } from "../core/bars"
import { moveRange, resizeRange } from "../core/timeline"
import type { GanttActions } from "./actions"
import type { GanttState } from "./types"

/**
 * 図にフォーカスがあるときのキー操作。処理したら true を返す。
 * 入力欄やダイアログの中のキーは、呼び出し側で除いておく。
 */
export const handleKey = (e: KeyboardEvent, s: GanttState, actions: GanttActions): boolean => {
    const { selection } = s
    const bar = selection?.type === "bar" ? s.bars.byId.get(selection.id) : undefined
    const taskId = selection?.type === "task" ? selection.id : bar?.bar.taskId
    const node = taskId === undefined ? undefined : s.tree.byId.get(taskId)
    const command = e.ctrlKey || e.metaKey

    if (command && !e.altKey) {
        const key = e.key.toLowerCase()
        if (key === "z") {
            if (e.shiftKey) actions.redo()
            else actions.undo()
        } else if (key === "y") {
            actions.redo()
        } else if (key === "c" && bar) {
            actions.copyBar(bar.bar.id)
        } else if (key === "v" && s.copied && taskId !== undefined) {
            const source = s.copied
            const range = s.bars.byId.get(source.id) ?? barRange(source)
            if (!range) return false
            // 同じ行なら元のバーの直後に、別の行なら同じ日に置く。
            const start = source.taskId === taskId ? range.end + 1 : range.start
            actions.pasteBar(source, taskId, start)
        } else {
            return false
        }
        return true
    }
    if (command) return false

    const selectRow = (index: number): boolean => {
        const row = s.rows[Math.min(s.rows.length - 1, Math.max(0, index))]
        if (!row) return false
        actions.select({ type: "task", id: row.task.id })
        actions.reveal({ kind: "task", id: row.task.id })
        return true
    }
    const selectBar = (id: string) => {
        actions.select({ type: "bar", id })
        actions.reveal({ kind: "bar", id })
    }
    const row = taskId === undefined ? undefined : s.rowIndex.get(taskId)

    switch (e.key) {
        case "ArrowUp":
        case "ArrowDown": {
            const step = e.key === "ArrowUp" ? -1 : 1
            if (e.altKey) {
                if (selection?.type !== "task") return false
                actions.moveTaskBy(selection.id, step < 0 ? "up" : "down")
                return true
            }
            return selectRow(row === undefined ? 0 : row + step)
        }
        case "Home":
            return selectRow(0)
        case "End":
            return selectRow(s.rows.length - 1)
        case "ArrowLeft":
        case "ArrowRight": {
            const step = e.key === "ArrowLeft" ? -1 : 1
            if (bar && e.altKey) {
                const task = s.tree.byId.get(bar.bar.taskId)?.task
                const snap = s.props.snap ?? "day"
                // 1 日か 1 列ぶん動かす。月表示の列は日数が違うので、幅ではなく日で数える。
                const unit =
                    snap === "column"
                        ? s.timeline.columnWidth
                        : s.timeline.dayToX(bar.start + 1) - s.timeline.dayToX(bar.start)
                const range = e.shiftKey
                    ? resizeRange(s.timeline, bar, "end", step * unit, snap)
                    : moveRange(s.timeline, bar, step * unit, snap)
                const feature = e.shiftKey ? "barResize" : "barMove"
                if (!s.can(feature, task, bar.bar) || (e.shiftKey && bar.bar.milestone)) return true
                actions.placeBar(bar.bar.id, range)
                actions.reveal({ kind: "bar", id: bar.bar.id })
                return true
            }
            if (!node) return false
            if (e.altKey) {
                actions.moveTaskBy(node.task.id, step < 0 ? "outdent" : "indent")
                return true
            }
            const bars = s.showBars ? (s.bars.byTask.get(node.task.id) ?? []) : []
            if (bar) {
                const next = bars[bars.indexOf(bar) + step]
                if (next) selectBar(next.bar.id)
                else if (step < 0) actions.select({ type: "task", id: node.task.id })
                return true
            }
            const closed = s.collapsed.has(node.task.id)
            if (step > 0) {
                if (closed && node.childIds.length > 0) actions.toggleCollapse(node.task.id)
                else if (bars[0]) selectBar(bars[0].bar.id)
            } else if (node.childIds.length > 0 && !closed) {
                actions.toggleCollapse(node.task.id)
            } else if (node.parentId) {
                selectRow(s.rowIndex.get(node.parentId) ?? 0)
            }
            return true
        }
        case "Enter":
        case "F2":
            if (bar) actions.openBar(bar.bar.id)
            else if (node) actions.editTask(node.task.id)
            else return false
            return true
        case "Delete":
        case "Backspace":
            if (!selection) return false
            actions.deleteSelection()
            return true
        case "Escape":
            if (s.fullscreen && !selection) return false
            actions.select(null)
            return true
        default:
            return false
    }
}
