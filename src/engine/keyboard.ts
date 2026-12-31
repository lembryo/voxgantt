import { barRange } from "../model/bars"
import { moveRange, resizeRange } from "../model/timeline"
import type { GanttActions } from "./actions"
import { taskOf, type GanttView } from "./view"

/** キーの入力。DOM と React の KeyboardEvent のどちらでも渡せる。 */
export type KeyInput = {
    key: string
    ctrlKey: boolean
    metaKey: boolean
    shiftKey: boolean
    altKey: boolean
}

/**
 * 図にフォーカスがあるときのキー操作。処理したら true を返す。
 * 入力欄やダイアログの中のキーは、呼び出し側で除いておく。
 */
export const handleKey = (input: KeyInput, view: GanttView, actions: GanttActions): boolean => {
    const { key, shiftKey, altKey } = input
    const { selection, layout, tree, timeline, bars, state } = view
    const selected = selection?.type === "bar" ? bars.byId.get(selection.id) : undefined
    const taskId = selection?.type === "task" ? selection.id : selected?.bar.taskId
    const node = taskId === undefined ? undefined : tree.byId.get(taskId)
    const row = taskId === undefined ? undefined : layout.find(taskId)

    const selectRow = (index: number): boolean => {
        const next = layout.rows[Math.min(layout.rows.length - 1, Math.max(0, index))]
        if (!next) return false
        const { id } = next.node.task
        actions.select({ type: "task", id })
        actions.reveal({ type: "task", id })
        return true
    }
    const selectBar = (id: string) => {
        actions.select({ type: "bar", id })
        actions.reveal({ type: "bar", id })
    }

    const paste = (): boolean => {
        const { copied } = state
        if (!copied || !taskId) return false
        const range = bars.byId.get(copied.id) ?? barRange(copied)
        if (!range) return false
        // 同じ行なら元のバーの直後に、別の行なら同じ日に置く。
        actions.pasteBar(copied, taskId, copied.taskId === taskId ? range.end + 1 : range.start)
        return true
    }

    if (input.ctrlKey || input.metaKey) {
        if (altKey) return false
        switch (key.toLowerCase()) {
            case "z":
                if (shiftKey) actions.redo()
                else actions.undo()
                return true
            case "y":
                actions.redo()
                return true
            case "c":
                if (!selected) return false
                actions.copyBar(selected.bar.id)
                return true
            case "v":
                return paste()
            default:
                return false
        }
    }

    /** Alt+← →: バーを動かす。Shift も押すと終わりだけを動かす。 */
    const nudgeBar = (step: number) => {
        if (!selected) return
        const { bar } = selected
        const feature = shiftKey ? "barResize" : "barMove"
        const task = taskOf(view, bar.taskId)
        if (!view.can(feature, { bar, task })) {
            actions.explainLock(task, bar)
            return
        }
        if (shiftKey && bar.milestone) return
        // 月表示では列の日数が違うので、1 日の幅はその場所で測る。
        const edge = shiftKey ? selected.end + 1 : selected.start
        const unit =
            view.snap === "column"
                ? timeline.columnWidth
                : Math.abs(timeline.xOf(edge + step) - timeline.xOf(edge))
        const range = shiftKey
            ? resizeRange(timeline, selected, "end", step * unit, view.snap)
            : moveRange(timeline, selected, step * unit, view.snap)
        actions.placeBar(bar.id, range)
        actions.reveal({ type: "bar", id: bar.id })
    }

    const moveSideways = (step: number): boolean => {
        if (!node) return false
        const own = view.showBars ? (bars.byTask.get(node.task.id)?.bars ?? []) : []
        if (selected) {
            const next = own[own.indexOf(selected) + step]
            if (next) selectBar(next.bar.id)
            else if (step < 0) actions.select({ type: "task", id: node.task.id })
            return true
        }
        const hasChildren = node.childIds.length > 0
        const closed = view.collapsed.has(node.task.id)
        if (step > 0) {
            if (closed && hasChildren) actions.toggleCollapse(node.task.id)
            else if (own[0]) selectBar(own[0].bar.id)
        } else if (hasChildren && !closed) {
            actions.toggleCollapse(node.task.id)
        } else if (node.parentId) {
            selectRow(layout.find(node.parentId)?.index ?? 0)
        }
        return true
    }

    switch (key) {
        case "ArrowUp":
        case "ArrowDown": {
            const step = key === "ArrowUp" ? -1 : 1
            if (!altKey) return selectRow(row ? row.index + step : 0)
            if (selection?.type !== "task") return false
            actions.stepTask(selection.id, step < 0 ? "up" : "down")
            return true
        }
        case "ArrowLeft":
        case "ArrowRight": {
            const step = key === "ArrowLeft" ? -1 : 1
            if (!altKey) return moveSideways(step)
            if (selected) nudgeBar(step)
            else if (node) actions.stepTask(node.task.id, step < 0 ? "outdent" : "indent")
            // 何も選んでいなくても処理したことにする。ブラウザの「戻る」で画面を離れさせないため。
            return true
        }
        case "Home":
            return selectRow(0)
        case "End":
            return selectRow(layout.rows.length - 1)
        case "Enter":
        case "F2":
            if (state.linking !== null) {
                if (selected) actions.finishLink(selected.bar.id)
            } else if (key === "Enter" && shiftKey && taskId !== undefined) {
                actions.addTask({ targetId: taskId, position: "after" })
            } else if (selected) actions.openBar(selected.bar.id)
            else if (node) actions.startEditing(node.task.id)
            else return false
            return true
        case "Delete":
        case "Backspace":
            if (!selection) return false
            actions.deleteSelection()
            return true
        case "Escape":
            if (state.linking !== null) actions.cancelLink()
            else if (state.copied) actions.clearCopied()
            else if (selection) actions.select(null)
            else if (view.mode !== "select") actions.setMode("select")
            else return false
            return true
        default:
            return false
    }
}
