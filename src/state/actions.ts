import { barRange, hasOverlap } from "../core/bars"
import { formatDay } from "../core/dates"
import type { DropTarget } from "../core/drop"
import { createsCycle, linkExists } from "../core/links"
import * as ops from "../core/operations"
import type { DayRange } from "../core/timeline"
import { ancestorIds, siblingIds, subtreeIds } from "../core/tree"
import { fill } from "../labels"
import type {
    ColumnContext,
    GanttBar,
    GanttChangeType,
    GanttData,
    GanttEvent,
    GanttLinkType,
    GanttMenuItem,
    GanttMenuTarget,
    GanttSelection,
    GanttTask,
} from "../types"
import { columnContext } from "./columns"
import { defaultMenuItems } from "./menu"
import type { GanttSetters, GanttState, Reveal } from "./types"

type EntityKind = "task" | "bar" | "link" | "event"
type RevealTarget = Reveal extends infer R ? (R extends Reveal ? Omit<R, "seq"> : never) : never

const randomId = (): string =>
    // randomUUID は https（と localhost）でしか使えない。
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/**
 * 画面から呼ぶ操作の一覧。
 * get はつねに最新の状態を返すので、この一覧は 1 度作れば作り直さなくてよい。
 */
export const createActions = (get: () => GanttState & GanttSetters) => {
    let revealSeq = 0

    const newId = (kind: EntityKind) => get().props.createId?.(kind) ?? randomId()

    const notify = (message: string) => {
        get().setNotice(message)
        get().props.onNotice?.(message)
    }

    const reveal = (target: RevealTarget) => {
        get().setReveal({ ...target, seq: ++revealSeq } as Reveal)
    }

    /** 変更をホストに渡す。変わらなかったときと、取り消されたときは false。 */
    const commit = (next: GanttData, type: GanttChangeType, id: string): boolean => {
        const s = get()
        if (next === s.data) return false
        const change = { type, id, previous: s.data }
        const result = s.props.onBeforeChange?.(next, change)
        if (result === false) return false
        const final = typeof result === "object" && result !== null ? result : next
        s.setNotice(null)
        s.publish(final, "edit")
        s.props.onChange?.(final, change)
        return true
    }

    const travel = (direction: "undo" | "redo") => {
        const s = get()
        if (!s.can("undo")) return
        const next = s.history(direction)
        if (!next) return
        s.setNotice(null)
        s.publish(next, direction)
        s.props.onChange?.(next, { type: direction, previous: s.data })
    }

    const select = (selection: GanttSelection) => {
        const s = get()
        if (s.selection?.id === selection?.id && s.selection?.type === selection?.type) return
        s.setNotice(null)
        s.setSelection(selection)
    }

    const expand = (ids: string[]) => {
        const s = get()
        if (!ids.some((id) => s.collapsed.has(id))) return
        s.setCollapsed([...s.collapsed].filter((id) => !ids.includes(id)))
    }

    const confirm = async (message: string): Promise<boolean> => {
        const s = get()
        if (s.props.confirm) return s.props.confirm(message)
        return new Promise((resolve) => s.setDialog({ kind: "confirm", message, resolve }))
    }

    const taskOf = (id: string): GanttTask | undefined => get().tree.byId.get(id)?.task
    const barOf = (id: string): GanttBar | undefined => get().bars.byId.get(id)?.bar

    // --- 行 ---

    const insertTask = (
        parentId: string | null | undefined,
        place: { afterId?: string; first?: boolean } = {},
    ) => {
        const s = get()
        if (!s.can("taskAdd")) return
        const id = newId("task")
        const task: GanttTask = { id, name: s.labels.newTask, ...(parentId && { parentId }) }
        if (!commit(ops.addTask(s.data, task, place), "task.add", id)) return
        if (parentId) expand([parentId, ...ancestorIds(s.tree, parentId)])
        select({ type: "task", id })
        const column = s.columns.find((c) => c.id === "name")
        if (column?.parse) s.setEditing({ taskId: id, columnId: "name" })
        reveal({ kind: "task", id })
    }

    /** すぐ下に見える位置へ足す。開いている親の下なら、最初の子になる。 */
    const insertBelow = (taskId: string) => {
        const s = get()
        const node = s.tree.byId.get(taskId)
        if (!node) return
        if (node.childIds.length > 0 && !s.collapsed.has(taskId)) {
            insertTask(taskId, { first: true })
        } else {
            insertTask(node.parentId, { afterId: taskId })
        }
    }

    const cellContext = (taskId: string): ColumnContext | null => {
        const node = get().tree.byId.get(taskId)
        return node ? columnContext(get(), node) : null
    }

    /** 表の入力を反映する。受け付けられなければ理由を返す。 */
    const commitCell = (taskId: string, columnId: string, text: string): string | null => {
        const s = get()
        const ctx = cellContext(taskId)
        const parse = s.columns.find((column) => column.id === columnId)?.parse
        if (!ctx || !parse) return null
        const result = parse(text, ctx)
        if (typeof result === "string") return result
        commit(ops.updateTask(s.data, taskId, result), "task.update", taskId)
        return null
    }

    const editTask = (taskId: string) => {
        const s = get()
        const task = taskOf(taskId)
        const column =
            s.columns.find((c) => c.id === "name" && c.parse) ?? s.columns.find((c) => c.parse)
        if (task && column && s.can("taskEdit", task)) {
            s.setEditing({ taskId, columnId: column.id })
            reveal({ kind: "task", id: taskId })
        }
    }

    const duplicateTask = (taskId: string) => {
        const s = get()
        if (!s.can("taskDuplicate")) return
        const result = ops.duplicateTask(s.data, taskId, newId, (name) =>
            fill(s.labels.copyOf, { name }),
        )
        if (result && commit(result.data, "task.duplicate", result.id)) {
            select({ type: "task", id: result.id })
            reveal({ kind: "task", id: result.id })
        }
    }

    /** 子孫やバーに編集できないものがあると、行ごとは消せない。 */
    const canDeleteTask = (taskId: string): boolean => {
        const s = get()
        return (
            s.can("taskDelete") &&
            subtreeIds(s.tree, taskId).every(
                (id) =>
                    !taskOf(id)?.readOnly &&
                    !(s.bars.byTask.get(id) ?? []).some((placed) => placed.bar.readOnly),
            )
        )
    }

    const deleteTask = async (taskId: string) => {
        const task = taskOf(taskId)
        if (!task || !canDeleteTask(taskId)) return
        const { props, labels } = get()
        if (props.confirmDelete !== "never") {
            if (!(await confirm(fill(labels.confirmDeleteTask, { name: task.name })))) return
        }
        // 確認を待つ間に変わっているかもしれないので、最新の状態から計算する。
        const s = get()
        const index = s.rowIndex.get(taskId) ?? 0
        const removed = new Set(subtreeIds(s.tree, taskId))
        const rest = s.rows.filter((row) => !removed.has(row.task.id))
        if (!commit(ops.removeTask(s.data, taskId), "task.delete", taskId)) return
        const next = rest[Math.min(index, rest.length - 1)]
        select(next ? { type: "task", id: next.task.id } : null)
    }

    const moveTo = (id: string, targetId: string, position: ops.DropPosition) => {
        const s = get()
        if (!s.can("taskMove", taskOf(id))) return
        if (!commit(ops.moveTask(s.data, id, targetId, position), "task.move", id)) return
        if (position === "inside") expand([targetId])
        reveal({ kind: "task", id })
    }

    /** 動かす先。動かせないときは null。 */
    const moveStep = (id: string, step: "up" | "down" | "indent" | "outdent") => {
        const s = get()
        const node = s.tree.byId.get(id)
        if (!node || !s.can("taskMove", node.task)) return null
        const siblings = siblingIds(s.tree, id)
        const index = siblings.indexOf(id)
        const previous = siblings[index - 1]
        const next = siblings[index + 1]
        const free = s.props.taskMoveScope !== "siblings"
        if (step === "up" && previous) return { targetId: previous, position: "before" as const }
        if (step === "down" && next) return { targetId: next, position: "after" as const }
        if (step === "indent" && previous && free)
            return { targetId: previous, position: "inside" as const }
        if (step === "outdent" && node.parentId && free)
            return { targetId: node.parentId, position: "after" as const }
        return null
    }

    const moveTaskBy = (id: string, step: "up" | "down" | "indent" | "outdent") => {
        const target = moveStep(id, step)
        if (target) moveTo(id, target.targetId, target.position)
    }

    // --- バー ---

    const overlapError = (taskId: string, range: DayRange, exceptId?: string): string | null => {
        const s = get()
        return s.props.allowOverlap === false && hasOverlap(s.bars, taskId, range, exceptId)
            ? s.labels.errorOverlap
            : null
    }

    /** バーを保存する。受け付けられなければ理由を返す。 */
    const saveBar = (bar: GanttBar, isNew: boolean): string | null => {
        const s = get()
        const range = barRange(bar)
        if (!range || (!bar.milestone && bar.start > bar.end)) return s.labels.errorDates
        const error = overlapError(bar.taskId, range, bar.id)
        if (error) return error
        const next = isNew
            ? ops.addBar(s.data, bar)
            : ops.updateBar(s.data, bar.id, ops.replacement(barOf(bar.id), bar))
        if (commit(next, isNew ? "bar.add" : "bar.update", bar.id) && isNew) {
            select({ type: "bar", id: bar.id })
        }
        return null
    }

    const createBar = (taskId: string, range: DayRange) => {
        const s = get()
        if (!s.can("barCreate", taskOf(taskId))) return
        const error = overlapError(taskId, range)
        if (error) return notify(error)
        const bar: GanttBar = {
            id: newId("bar"),
            taskId,
            start: formatDay(range.start),
            end: formatDay(range.end),
        }
        if (s.components.BarEditor) s.setDialog({ kind: "bar", bar, isNew: true })
        else saveBar(bar, true)
    }

    const openBar = (id: string) => {
        const s = get()
        const bar = barOf(id)
        if (!bar || !s.components.BarEditor || !s.can("barEdit", taskOf(bar.taskId), bar)) return
        select({ type: "bar", id })
        s.setDialog({ kind: "bar", bar, isNew: false })
    }

    /** ドラッグやキー操作で決まった期間（と行）を反映する。 */
    const placeBar = (id: string, range: DayRange, taskId?: string) => {
        const s = get()
        const bar = barOf(id)
        if (!bar) return
        const target = taskId ?? bar.taskId
        const error = overlapError(target, range, id)
        if (error) return notify(error)
        const patch = {
            start: formatDay(range.start),
            end: formatDay(range.end),
            taskId: target,
        }
        commit(ops.updateBar(s.data, id, patch), "bar.update", id)
    }

    const copyBar = (id: string) => {
        const s = get()
        const bar = barOf(id)
        if (!bar || !s.can("barCopy")) return
        s.setCopied(bar)
        notify(s.labels.copied)
    }

    /** bar と同じ長さのバーを、start から始まるように置く。 */
    const pasteBar = (bar: GanttBar, taskId: string, start: number) => {
        const s = get()
        const source = barRange(bar)
        if (!source || !s.can("barCopy", taskOf(taskId))) return
        const range = { start, end: start + source.end - source.start }
        const error = overlapError(taskId, range)
        if (error) return notify(error)
        const copy: GanttBar = {
            ...bar,
            id: newId("bar"),
            taskId,
            start: formatDay(range.start),
            end: formatDay(range.end),
        }
        delete copy.readOnly
        if (commit(ops.addBar(s.data, copy), "bar.add", copy.id)) {
            select({ type: "bar", id: copy.id })
            reveal({ kind: "bar", id: copy.id })
        }
    }

    const deleteBar = async (id: string) => {
        const bar = barOf(id)
        if (!bar || !get().can("barDelete", taskOf(bar.taskId), bar)) return
        if (get().props.confirmDelete === "always") {
            if (!(await confirm(get().labels.confirmDelete))) return
        }
        if (commit(ops.removeBar(get().data, id), "bar.delete", id)) {
            select({ type: "task", id: bar.taskId })
        }
    }

    // --- 矢印 ---

    /** つなげない理由。つなげるなら null。 */
    const linkError = (from: string, to: string): string | null => {
        const { data, labels } = get()
        const links = data.links ?? []
        if (linkExists(links, from, to)) return labels.errorLinkExists
        return createsCycle(links, from, to) ? labels.errorLinkCycle : null
    }

    const connect = (from: string, to: string, type: GanttLinkType) => {
        const s = get()
        if (!s.can("linkCreate")) return
        const error = linkError(from, to)
        if (error) return notify(error)
        const id = newId("link")
        if (commit(ops.addLink(s.data, { id, from, to, type }), "link.add", id)) {
            select({ type: "link", id })
        }
    }

    const deleteLink = async (id: string) => {
        if (!get().can("linkDelete")) return
        if (get().props.confirmDelete === "always") {
            if (!(await confirm(get().labels.confirmDelete))) return
        }
        if (commit(ops.removeLink(get().data, id), "link.delete", id)) select(null)
    }

    // --- 行事 ---

    const openEvent = (event: GanttEvent) => {
        const s = get()
        s.props.onEventClick?.(event)
        if (s.components.EventEditor && s.can("eventEdit")) {
            s.setDialog({ kind: "event", event, isNew: false })
        }
    }

    const createEvent = (day: number) => {
        const s = get()
        if (!s.components.EventEditor || !s.can("eventEdit")) return
        const event = { id: newId("event"), date: formatDay(day), title: "" }
        s.setDialog({ kind: "event", event, isNew: true })
    }

    const saveEvent = (event: GanttEvent, isNew: boolean): string | null => {
        const s = get()
        if (!event.title.trim() || !event.date) return s.labels.errorRequired
        commit(ops.saveEvent(s.data, event), isNew ? "event.add" : "event.update", event.id)
        return null
    }

    const deleteEvent = async (id: string) => {
        if (get().props.confirmDelete === "always") {
            if (!(await confirm(get().labels.confirmDelete))) return
        }
        commit(ops.removeEvent(get().data, id), "event.delete", id)
    }

    const actions = {
        notify,
        reveal,
        undo: () => travel("undo"),
        redo: () => travel("redo"),
        select,
        expand,
        toggleCollapse: (id: string) => {
            const s = get()
            if (s.collapsed.has(id)) expand([id])
            else s.setCollapsed([...s.collapsed, id])
        },
        expandAll: () => get().setCollapsed([]),
        collapseAll: () => {
            const s = get()
            s.setCollapsed(s.tree.nodes.filter((n) => n.childIds.length > 0).map((n) => n.task.id))
        },

        addRootTask: () => insertTask(null),
        addChildTask: (parentId: string) => insertTask(parentId),
        insertBelow,
        editTask,
        commitCell,
        duplicateTask,
        canDeleteTask,
        deleteTask,
        dropTask: (id: string, drop: DropTarget) => moveTo(id, drop.targetId, drop.position),
        moveStep,
        moveTaskBy,

        createBar,
        openBar,
        saveBar,
        placeBar,
        overlapError,
        copyBar,
        pasteBar,
        deleteBar,

        linkError,
        connect,
        deleteLink,

        openEvent,
        createEvent,
        saveEvent,
        deleteEvent,

        deleteSelection: () => {
            const { selection } = get()
            if (selection?.type === "task") void deleteTask(selection.id)
            else if (selection?.type === "bar") void deleteBar(selection.id)
            else if (selection?.type === "link") void deleteLink(selection.id)
        },
        openMenu: (target: GanttMenuTarget, x: number, y: number) => {
            const s = get()
            const defaults = defaultMenuItems(target, s, actions)
            const items = s.props.menuItems?.(target, defaults) ?? defaults
            if (items.length > 0) s.setMenu({ x, y, items })
        },
        showMenu: (items: GanttMenuItem[], x: number, y: number) => get().setMenu({ x, y, items }),
        closeMenu: () => get().setMenu(null),
        /** 画面を閉じる。確認画面なら「いいえ」として扱う。 */
        closeDialog: (ok = false) => {
            const { dialog, setDialog } = get()
            if (!dialog) return
            setDialog(null)
            if (dialog.kind === "confirm") dialog.resolve(ok)
        },
    }
    return actions
}

export type GanttActions = ReturnType<typeof createActions>
