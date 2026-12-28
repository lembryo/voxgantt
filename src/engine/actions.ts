import { fill } from "../labels"
import { barRange, hasOverlap } from "../model/bars"
import { formatDay, parseDay } from "../model/dates"
import { createsCycle } from "../model/links"
import {
    compact,
    deleteBars,
    deleteTask as removeTask,
    diffGanttData,
    duplicateTask as copyTask,
    insertTask,
    moveTask as relocateTask,
    removeById,
    stepTarget,
    upsert,
    type DropPosition,
    type MoveStep,
} from "../model/operations"
import type { DayRange } from "../model/timeline"
import { ancestorIds, subtree } from "../model/tree"
import type {
    GanttBar,
    GanttChange,
    GanttChangeType,
    GanttData,
    GanttDiff,
    GanttEntityKind,
    GanttEvent,
    GanttLink,
    GanttLinkType,
    GanttMenuItem,
    GanttMenuTarget,
    GanttMode,
    GanttScale,
    GanttSelection,
} from "../types"
import { defaultMenuItems } from "./menu"
import type { EngineState, OwnValues, Reveal } from "./state"
import { taskOf, type GanttView } from "./view"

type Host = {
    view: () => GanttView
    patch: (changes: Partial<EngineState>) => void
}

/** 受け付けなかった理由。受け付けたら null。理由を伝えないときは空文字。 */
type Rejection = string | null

const MAX_HISTORY = 100

/** crypto.randomUUID は https と localhost でしか使えないので、無ければ同じ長さの乱数にする。 */
const randomId = (): string =>
    typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
              n.toString(16).padStart(2, "0"),
          ).join("")

const createChange = (
    type: GanttChangeType,
    id: string | undefined,
    previous: GanttData,
    next: GanttData,
): GanttChange => {
    let diff: GanttDiff | undefined
    return {
        type,
        ...(id !== undefined && { id }),
        previous,
        get diff() {
            return (diff ??= diffGanttData(previous, next))
        },
    }
}

/** 期間をバーに書き込む。終了日を省いた 1 日のバーは、省いたままにする。 */
const withRange = (bar: GanttBar, { start, end }: DayRange): GanttBar => {
    const next = { ...bar, start: formatDay(start) }
    if (bar.end !== undefined || end !== start) next.end = formatDay(end)
    return next
}

export type GanttActions = ReturnType<typeof createActions>

export const createActions = ({ view, patch }: Host) => {
    const createId = (kind: GanttEntityKind) => view().options.createId?.(kind) ?? randomId()

    const notify = (message: string) => {
        patch({ notice: message })
        view().options.onNotice?.(message)
    }

    /** ホストが持つ値なら知らせるだけ。そうでなければ自分の値も変える。 */
    const setOwn = <K extends keyof OwnValues>(
        key: K,
        value: OwnValues[K],
        onChange: ((value: OwnValues[K]) => void) | undefined,
    ) => {
        const current = view()
        if (Object.is(current[key], value)) return
        if (current.options[key] === undefined) patch({ [key]: value })
        onChange?.(value)
    }

    // --- データの変更 ---

    /** 新しいデータを反映する。undo / redo を除き、変更は必ずここを通る。 */
    const commit = (proposed: GanttData, type: GanttChangeType, id?: string): Rejection => {
        const { data: previous, options, state } = view()
        if (proposed === previous) return null
        let next = proposed
        let change = createChange(type, id, previous, next)
        const verdict = options.onBeforeChange?.(next, change)
        if (verdict === false) return ""
        if (typeof verdict === "string") {
            notify(verdict)
            return verdict
        }
        if (typeof verdict === "object") {
            next = verdict
            change = createChange(type, id, previous, next)
        }

        const { entries } = state.history
        const position = entries.lastIndexOf(previous)
        const past = position < 0 ? [previous] : entries.slice(0, position + 1)
        patch({
            history: { entries: [...past, next].slice(-MAX_HISTORY), canRedo: false },
            notice: null,
            ...(options.data === undefined && { data: next }),
        })
        options.onChange?.(next, change)
        return null
    }

    const travel = (type: "undo" | "redo") => {
        const { data: previous, options, state, canUndo, canRedo } = view()
        if (!(type === "undo" ? canUndo : canRedo)) return
        const { entries } = state.history
        const next = entries[entries.lastIndexOf(previous) + (type === "undo" ? -1 : 1)]
        if (!next) return
        patch({
            history: { entries, canRedo: true },
            notice: null,
            ...(options.data === undefined && { data: next }),
        })
        options.onChange?.(next, createChange(type, undefined, previous, next))
    }

    // --- 表示 ---

    const select = (selection: GanttSelection) => {
        const { selection: current, state, options } = view()
        if (state.notice !== null) patch({ notice: null })
        if (current?.type === selection?.type && current?.id === selection?.id) return
        setOwn("selection", selection, options.onSelectionChange)
    }

    const setCollapsed = (ids: string[]) =>
        setOwn("collapsedIds", ids, view().options.onCollapsedChange)

    const expand = (ids: string[]) => {
        const { collapsed, collapsedIds } = view()
        if (!ids.some((id) => collapsed.has(id))) return
        setCollapsed(collapsedIds.filter((id) => !ids.includes(id)))
    }

    /** たたまれた親を開き、見える位置に出す。 */
    const reveal = (target: Reveal) => {
        const { bars, tree } = view()
        if (target.type !== "date") {
            const taskId = target.type === "task" ? target.id : bars.byId.get(target.id)?.bar.taskId
            if (taskId !== undefined) expand(ancestorIds(tree, taskId))
        }
        patch({ reveal: { ...target } })
    }

    /** 削除してよいかを利用者に聞く。 */
    const confirmDelete = async (kind: "task" | "other", message?: string): Promise<boolean> => {
        const { options, labels } = view()
        const rule = options.confirmDelete ?? "task"
        if (rule === "never" || (rule === "task" && kind !== "task")) return true
        const text = message ?? labels.confirmDelete
        if (options.confirm) return options.confirm(text)
        return new Promise((resolve) => {
            const answer = (ok: boolean) => {
                patch({ confirm: null })
                resolve(ok)
            }
            patch({ confirm: { message: text, answer } })
        })
    }

    // --- 行 ---

    const startEditing = (taskId: string, columnId = "name") => {
        const { can, columns } = view()
        const task = taskOf(view(), taskId)
        const editable = columns.some(({ id, parse }) => id === columnId && parse)
        if (task && editable && can("taskEdit", { task })) {
            patch({ editing: { taskId, columnId } })
        }
    }

    /** 落とす先に入ったときの親。 */
    const parentAt = (targetId: string, position: DropPosition): string | null =>
        position === "inside" ? targetId : (view().tree.byId.get(targetId)?.parentId ?? null)

    /** 行を足して、そのまま名前の入力に入る。 */
    const addTask = (place?: { targetId: string; position: DropPosition }) => {
        const { data, tree, can, labels } = view()
        const parentId = place && parentAt(place.targetId, place.position)
        if (!can("taskAdd", { task: taskOf(view(), parentId ?? undefined) })) return
        const task = { id: createId("task"), name: labels.newTask }
        if (commit(insertTask(data, tree, task, place), "task.add", task.id) !== null) return
        if (place?.position === "inside") expand([place.targetId])
        select({ type: "task", id: task.id })
        reveal({ type: "task", id: task.id })
        // ホストがまだデータを戻していないことがあるので、行を探さずに印だけを付ける。
        const named = view().columns.some(({ id, parse }) => id === "name" && parse)
        if (named && can("taskEdit", { task })) {
            patch({ editing: { taskId: task.id, columnId: "name" } })
        }
    }

    /** 入力欄の文字を反映する。 */
    const submitEditing = (text: string): Rejection => {
        const { state, columns, tree, data, columnContext } = view()
        const { editing } = state
        const node = editing && tree.byId.get(editing.taskId)
        const column = columns.find(({ id }) => id === editing?.columnId)
        if (!node || !column?.parse) return null
        const result = column.parse(text, columnContext(node))
        if (typeof result === "string") return result
        const tasks = upsert(data.tasks, { ...node.task, ...result, id: node.task.id })
        const next = tasks === data.tasks ? data : { ...data, tasks }
        const rejected = commit(next, "task.update", node.task.id)
        if (rejected === null) patch({ editing: null })
        return rejected
    }

    /** その親の下へ移してよいか。 */
    const canEnter = (taskId: string, parentId: string | null): boolean => {
        const { options, can } = view()
        const task = taskOf(view(), taskId)
        const parent = parentId === null ? null : taskOf(view(), parentId)
        if (!task || parent === undefined || !can("taskMove", { task })) return false
        return options.canMoveTask?.(task, parent) ?? true
    }

    const moveTask = (id: string, targetId: string, position: DropPosition) => {
        const { data, tree } = view()
        if (!canEnter(id, parentAt(targetId, position))) return
        const next = relocateTask(data, tree, id, targetId, position)
        if (commit(next, "task.move", id) !== null) return
        if (position === "inside") expand([targetId])
        reveal({ type: "task", id })
    }

    /** 1 段だけ動かすときの行き先。動かせなければ null。 */
    const stepOf = (id: string, step: MoveStep) => {
        const target = stepTarget(view().tree, id, step)
        return target && canEnter(id, parentAt(target.targetId, target.position)) ? target : null
    }

    const stepTask = (id: string, step: MoveStep) => {
        const target = stepOf(id, step)
        if (target) moveTask(id, target.targetId, target.position)
    }

    const duplicateTask = (id: string) => {
        const { data, tree, can, labels } = view()
        const task = taskOf(view(), id)
        if (!task || !can("taskDuplicate", { task })) return
        const name = fill(labels.copyOf, { name: task.name })
        const copy = copyTask(data, tree, id, name, createId)
        if (!copy || commit(copy.data, "task.duplicate", copy.id) !== null) return
        select({ type: "task", id: copy.id })
        reveal({ type: "task", id: copy.id })
    }

    /** 子孫やバーに変更できないものがあれば、行も消せない。 */
    const canDeleteTask = (id: string): boolean => {
        const { tree, bars, can } = view()
        const nodes = subtree(tree, id)
        return (
            nodes.length > 0 &&
            nodes.every(
                ({ task }) =>
                    can("taskDelete", { task }) &&
                    !bars.byTask.get(task.id)?.bars.some(({ bar }) => bar.readOnly),
            )
        )
    }

    const deleteTask = async (id: string) => {
        const task = taskOf(view(), id)
        if (!task || !canDeleteTask(id)) return
        const message = fill(view().labels.confirmDeleteTask, { name: task.name })
        // 確認している間に状況が変わることがあるので、もう一度調べる。
        if (!(await confirmDelete("task", message)) || !canDeleteTask(id)) return
        const { data, tree, layout } = view()
        const gone = new Set(subtree(tree, id).map((node) => node.task.id))
        // キーで続けて操作できるよう、次の行（無ければ前の行）を選ぶ。
        const index = layout.find(id)?.index ?? 0
        const next =
            layout.rows.slice(index).find(({ node }) => !gone.has(node.task.id)) ??
            layout.rows[index - 1]
        if (commit(removeTask(data, tree, id), "task.delete", id) !== null) return
        select(next ? { type: "task", id: next.node.task.id } : null)
    }

    // --- バー ---

    /** その期間に置けない理由。置けるなら null。 */
    const overlapError = (taskId: string, range: DayRange, exceptId?: string): Rejection => {
        const { options, bars, labels } = view()
        if (options.allowOverlap !== false) return null
        return hasOverlap(bars, taskId, range, exceptId) ? labels.errorOverlap : null
    }

    const commitBar = (bar: GanttBar, type: "bar.add" | "bar.update"): Rejection => {
        const { data, labels } = view()
        const range = barRange(bar)
        const reversed = !bar.milestone && bar.end !== undefined && bar.end < bar.start
        if (!range || reversed) return labels.errorDates
        const error = overlapError(bar.taskId, range, bar.id)
        if (error) return error
        const bars = upsert(data.bars, bar)
        return commit(bars === data.bars ? data : { ...data, bars }, type, bar.id)
    }

    /** 編集画面を通さない変更。受け付けなければ、理由を画面に出す。 */
    const applyBar = (bar: GanttBar, type: "bar.add" | "bar.update"): boolean => {
        const rejected = commitBar(bar, type)
        if (rejected) notify(rejected)
        return rejected === null
    }

    /** 新しいバーを作る。編集画面があれば、保存するまで足さない。 */
    const createBar = (taskId: string, range: DayRange) => {
        const { can, options } = view()
        const task = taskOf(view(), taskId)
        if (!task || !can("barCreate", { task })) return
        const bar = withRange({ id: createId("bar"), taskId, start: "", end: "" }, range)
        if (options.components?.BarEditor !== null) {
            patch({ dialog: { type: "bar", bar, task, isNew: true } })
        } else if (applyBar(bar, "bar.add")) {
            select({ type: "bar", id: bar.id })
        }
    }

    const openBar = (id: string) => {
        const { bars, can, options } = view()
        const bar = bars.byId.get(id)?.bar
        const task = taskOf(view(), bar?.taskId)
        if (!bar || !task || options.components?.BarEditor === null) return
        if (!can("barEdit", { task, bar })) return
        patch({ dialog: { type: "bar", bar, task, isNew: false } })
    }

    const saveBar = (bar: GanttBar, isNew: boolean): Rejection => {
        const rejected = commitBar(bar, isNew ? "bar.add" : "bar.update")
        if (rejected === null) select({ type: "bar", id: bar.id })
        return rejected
    }

    const placeBar = (id: string, range: DayRange, taskId?: string) => {
        const placed = view().bars.byId.get(id)
        if (!placed) return
        const { bar } = placed
        const same = placed.start === range.start && placed.end === range.end
        const target = taskId ?? bar.taskId
        if (same && target === bar.taskId) return
        applyBar({ ...withRange(bar, range), taskId: target }, "bar.update")
    }

    /** 消せるなら、そのバー。 */
    const deletableBar = (id: string): GanttBar | undefined => {
        const { bars, can } = view()
        const bar = bars.byId.get(id)?.bar
        return bar && can("barDelete", { bar, task: taskOf(view(), bar.taskId) }) ? bar : undefined
    }

    const deleteBar = async (id: string): Promise<boolean> => {
        if (!deletableBar(id) || !(await confirmDelete("other"))) return false
        const bar = deletableBar(id)
        if (!bar) return false
        const next = deleteBars(view().data, (item) => item.id === id)
        if (commit(next, "bar.delete", id) !== null) return false
        select({ type: "task", id: bar.taskId })
        return true
    }

    const copyBar = (id: string) => {
        const { bars, can, labels } = view()
        const bar = bars.byId.get(id)?.bar
        if (!bar || !can("barCopy", { bar, task: taskOf(view(), bar.taskId) })) return
        patch({ copied: bar })
        notify(labels.copied)
    }

    const canPaste = (taskId: string): boolean => {
        const task = taskOf(view(), taskId)
        return task !== undefined && !task.readOnly && view().can("barCopy", { task })
    }

    /** コピーを、同じ日数で start から始まるように置く。 */
    const pasteBar = (source: GanttBar, taskId: string, start: number) => {
        const range = barRange(source)
        if (!range || !canPaste(taskId)) return
        const copy = compact({ ...source, id: createId("bar"), taskId, readOnly: undefined })
        const bar = withRange(copy, { start, end: start + range.end - range.start })
        if (!applyBar(bar, "bar.add")) return
        select({ type: "bar", id: bar.id })
        reveal({ type: "bar", id: bar.id })
    }

    // --- 矢印 ---

    /** 矢印を引けない理由。引けるなら null。 */
    const linkError = (from: string, to: string): Rejection => {
        const { data, labels } = view()
        const links = data.links ?? []
        if (links.some((link) => link.from === from && link.to === to)) {
            return labels.errorLinkExists
        }
        return createsCycle(links, from, to) ? labels.errorLinkCycle : null
    }

    const connect = (from: string, to: string, type: GanttLinkType) => {
        const { data, can } = view()
        if (!can("linkCreate")) return
        const error = linkError(from, to)
        if (error) {
            notify(error)
            return
        }
        const link: GanttLink = { id: createId("link"), from, to, type }
        commit({ ...data, links: [...(data.links ?? []), link] }, "link.add", link.id)
    }

    const deleteLink = async (id: string) => {
        if (!view().can("linkDelete") || !(await confirmDelete("other"))) return
        const { data } = view()
        const links = removeById(data.links ?? [], id)
        if (links !== data.links) commit({ ...data, links }, "link.delete", id)
    }

    // --- イベント ---

    const createEvent = (day: number) => {
        const { can, options } = view()
        if (!can("eventEdit") || options.components?.EventEditor === null) return
        const event = { id: createId("event"), date: formatDay(day), title: "" }
        patch({ dialog: { type: "event", event, isNew: true } })
    }

    const openEvent = (event: GanttEvent) => {
        const { can, options } = view()
        options.onEventClick?.(event)
        if (!can("eventEdit") || options.components?.EventEditor === null) return
        patch({ dialog: { type: "event", event, isNew: false } })
    }

    const saveEvent = (event: GanttEvent, isNew: boolean): Rejection => {
        const { data, labels } = view()
        if (!event.title.trim() || parseDay(event.date) === null) return labels.errorRequired
        const events = upsert(data.events ?? [], event)
        const next = events === data.events ? data : { ...data, events }
        return commit(next, isNew ? "event.add" : "event.update", event.id)
    }

    const deleteEvent = async (id: string): Promise<boolean> => {
        if (!view().can("eventEdit") || !(await confirmDelete("other"))) return false
        const { data } = view()
        const events = removeById(data.events ?? [], id)
        const next = events === data.events ? data : { ...data, events }
        return commit(next, "event.delete", id) === null
    }

    // --- メニュー ---

    const openMenu = (target: GanttMenuTarget, x: number, y: number): void => {
        const defaults = defaultMenuItems(target, view(), actions)
        const items = view().options.menuItems?.(target, defaults) ?? defaults
        if (items.length > 0) patch({ menu: { items, x, y } })
    }

    const actions = {
        undo: () => travel("undo"),
        redo: () => travel("redo"),

        notify,
        clearNotice: () => patch({ notice: null }),
        select,
        reveal,
        setScale: (scale: GanttScale) => setOwn("scale", scale, view().options.onScaleChange),
        setMode: (mode: GanttMode) => {
            patch({ notice: null, copied: null })
            setOwn("mode", mode, view().options.onModeChange)
        },
        setShowBars: (show: boolean) => setOwn("showBars", show, view().options.onShowBarsChange),
        setFullscreen: (fullscreen: boolean) => patch({ fullscreen }),
        toggleCollapse: (id: string) => {
            const { collapsed, collapsedIds } = view()
            if (collapsed.has(id)) expand([id])
            else setCollapsed([...collapsedIds, id])
        },
        expandAll: () => setCollapsed([]),
        collapseAll: () => {
            const parents = view().tree.nodes.filter(({ childIds }) => childIds.length > 0)
            setCollapsed(parents.map(({ task }) => task.id))
        },

        startEditing,
        submitEditing,
        cancelEditing: () => patch({ editing: null }),
        addTask,
        canEnter,
        moveTask,
        stepOf,
        stepTask,
        duplicateTask,
        canDeleteTask,
        deleteTask,

        overlapError,
        createBar,
        openBar,
        saveBar,
        placeBar,
        deleteBar,
        copyBar,
        clearCopied: () => patch({ copied: null, notice: null }),
        canPaste,
        pasteBar,

        linkError,
        connect,
        deleteLink,

        createEvent,
        openEvent,
        saveEvent,
        deleteEvent,

        openMenu,
        /** 決まった項目のメニューを出す。 */
        showMenu: (items: GanttMenuItem[], x: number, y: number) =>
            patch({ menu: { items, x, y } }),
        closeMenu: () => patch({ menu: null }),
        closeDialog: () => patch({ dialog: null }),
        deleteSelection: () => {
            const { selection } = view()
            if (selection?.type === "task") void deleteTask(selection.id)
            else if (selection?.type === "bar") void deleteBar(selection.id)
            else if (selection?.type === "link") void deleteLink(selection.id)
        },
    }
    return actions
}
