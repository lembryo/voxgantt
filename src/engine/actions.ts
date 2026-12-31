import { fill } from "../labels"
import { barRange, hasOverlap, type PlacedBar } from "../model/bars"
import { formatDay, parseDay } from "../model/dates"
import { createsCycle, defaultSide, pickLinkType } from "../model/links"
import {
    compact,
    deleteBars,
    deleteTask as removeTask,
    diffGanttData,
    duplicateTask as copyTask,
    insertTask,
    moveTask as relocateTask,
    removeById,
    sameData,
    stepTarget,
    upsert,
    type DropPosition,
    type MoveStep,
} from "../model/operations"
import { clamp, type DayRange } from "../model/timeline"
import { ancestorIds, buildTree, subtree } from "../model/tree"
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
    GanttTask,
} from "../types"
import { defaultMenuItems } from "./menu"
import type { AddedRow, EngineState, OwnValues, Reveal } from "./state"
import { isLocked, linkTarget, taskOf, type GanttView } from "./view"

type Host = {
    view: () => GanttView
    patch: (changes: Partial<EngineState>) => void
}

/** 受け付けなかった理由。受け付けたら null。理由を伝えないときは空文字。 */
type Rejection = string | null

/** 元に戻せる回数。 */
const MAX_UNDO = 100

/** onBeforeChange が返したデータか。async 関数の Promise などを、データとして扱わないため。 */
const isData = (value: object): value is GanttData =>
    "tasks" in value && Array.isArray(value.tasks) && "bars" in value && Array.isArray(value.bars)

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

const isSamePlace = (placed: PlacedBar, taskId: string, { start, end }: DayRange): boolean =>
    placed.bar.taskId === taskId && placed.start === start && placed.end === end

/** 変わったものの代表を 1 つ選ぶ。元に戻したとき、どこが変わったかを見せるために使う。 */
const changedItem = (
    { tasks, bars, links }: GanttDiff,
    previous: GanttData,
    next: GanttData,
): GanttSelection => {
    const [task] = tasks.added
    if (task) return { type: "task", id: task.id }
    const [bar] = [...bars.added, ...bars.updated]
    if (bar) return { type: "bar", id: bar.id }
    const [link] = [...links.added, ...links.updated]
    if (link) return { type: "link", id: link.id }
    // 消えたものは見せられないので、あった場所の行を見せる。
    const taskId =
        bars.removed[0]?.taskId ??
        tasks.updated[0]?.id ??
        tasks.order?.find((id, i) => id !== previous.tasks[i]?.id) ??
        next.bars.find(({ id }) => id === links.removed[0]?.from)?.taskId
    if (taskId === undefined || !next.tasks.some(({ id }) => id === taskId)) return null
    return { type: "task", id: taskId }
}

export type GanttActions = ReturnType<typeof createActions>

export const createActions = ({ view, patch }: Host) => {
    const createId = (kind: GanttEntityKind) => view().options.createId?.(kind) ?? randomId()

    let noticeId = 0
    const notify = (message: string) => {
        patch({ notice: { id: ++noticeId, text: message } })
        view().options.onNotice?.(message)
    }

    /** いまのお知らせを、次の選択で消さない。欄の外を押して終えたとき、その押下で消えるため。 */
    const keepNotice = () => {
        const { notice } = view().state
        if (notice) patch({ notice: { ...notice, keep: true } })
    }

    /** 編集禁止のために何も起きないとき、その理由を伝える。 */
    const explainLock = (task?: GanttTask, bar?: GanttBar) => {
        if (isLocked(view(), task, bar)) notify(view().labels.errorReadOnly)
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

    const historyPosition = (entries: GanttData[], data: GanttData): number =>
        entries.findLastIndex((entry) => sameData(entry, data))

    /**
     * 新しいデータを反映する。undo / redo を除き、変更は必ずここを通る。
     * replaced は、履歴の新しいほうから置き換える数。続いた変更を、1 回で元に戻せるようにする。
     * 断られた理由は、ここで伝える。
     */
    const commit = (
        proposed: GanttData,
        type: GanttChangeType,
        id?: string,
        replaced = 0,
    ): Rejection => {
        const { data: previous, options, state } = view()
        if (proposed === previous) return null
        let next = proposed
        let change = createChange(type, id, previous, next)
        const verdict = options.onBeforeChange?.(next, change)
        // 元のデータを返されたら、何も変えないということなので、断られたのと同じに扱う。
        if (verdict === false || verdict === previous) return ""
        if (typeof verdict === "string") {
            notify(verdict)
            return verdict
        }
        // 型では禁じているが、JavaScript からは null も届く。何も返さないのと同じに扱う。
        if (typeof verdict === "object" && verdict !== null) {
            if (!isData(verdict)) {
                console.error(
                    "voxgantt: onBeforeChange must return GanttData, a boolean, a string or nothing. Async functions are not supported.",
                )
                return ""
            }
            next = verdict
            change = createChange(type, id, previous, next)
        }

        const { entries } = state.history
        const position = historyPosition(entries, previous)
        const past = position < 0 ? [previous] : entries.slice(0, position + 1 - replaced)
        patch({
            history: { entries: [...past, next].slice(-MAX_UNDO - 1), canRedo: false },
            notice: null,
            ...(options.data === undefined && { data: next }),
        })
        options.onChange?.(next, change)
        return null
    }

    const travel = (type: "undo" | "redo") => {
        const { data: previous, options, state, canUndo, canRedo } = view()
        if (!(type === "undo" ? canUndo : canRedo)) return
        const { history } = state
        const position = historyPosition(history.entries, previous)
        // まだ戻していないのに先があれば、ホストが反映しなかった変更。やり直せないよう、ここで捨てる。
        const entries = history.canRedo ? history.entries : history.entries.slice(0, position + 1)
        const next = entries[position + (type === "undo" ? -1 : 1)]
        if (!next) return
        patch({
            history: { entries, canRedo: true },
            notice: null,
            ...(options.data === undefined && { data: next }),
        })
        const change = createChange(type, undefined, previous, next)
        options.onChange?.(next, change)
        showChange(change.diff, previous, next)
    }

    /** 元に戻した場所を選び、見える位置に出す。 */
    const showChange = (diff: GanttDiff, previous: GanttData, next: GanttData) => {
        const item = changedItem(diff, previous, next)
        if (item) {
            select(item)
            const link = next.links?.find(({ id }) => item.type === "link" && id === item.id)
            if (link) reveal({ type: "bar", id: link.from }, next)
            else if (item.type !== "link") reveal({ type: item.type, id: item.id }, next)
            return
        }
        const { added, updated, removed } = diff.events
        const day = parseDay([...added, ...updated, ...removed][0]?.date)
        if (day !== null) reveal({ type: "date", day, ifHidden: true })
    }

    // --- 表示 ---

    const select = (selection: GanttSelection) => {
        const { state, options } = view()
        const current = options.selection === undefined ? state.selection : options.selection
        const { notice } = state
        if (notice) patch({ notice: notice.keep ? { ...notice, keep: false } : null })
        if (current?.type === selection?.type && current?.id === selection?.id) return
        setOwn("selection", selection, options.onSelectionChange)
    }

    const setCollapsed = (ids: string[]) => {
        const { collapsed, collapsedIds, options } = view()
        if (ids.length === collapsedIds.length && ids.every((id) => collapsed.has(id))) return
        setOwn("collapsedIds", ids, options.onCollapsedChange)
    }

    const expand = (ids: string[]) => {
        const { collapsed, collapsedIds } = view()
        if (!ids.some((id) => collapsed.has(id))) return
        setCollapsed(collapsedIds.filter((id) => !ids.includes(id)))
    }

    /** たたまれた親を開き、見える位置に出す。data は、ホストがまだ戻していない新しいデータ。 */
    const reveal = (target: Reveal, data = view().data) => {
        if (target.type !== "date") {
            const { type, id } = target
            const taskId = type === "task" ? id : data.bars.find((bar) => bar.id === id)?.taskId
            const tree = data === view().data ? view().tree : buildTree(data.tasks)
            if (taskId !== undefined) expand(ancestorIds(tree, taskId))
        }
        patch({ reveal: { ...target } })
    }

    /** 決められた期間の外に置いたものは見せられないので、そう伝える。 */
    const tellOutside = (range: DayRange) => {
        const { options, timeline, labels } = view()
        const before = parseDay(options.startDate) !== null && range.end < timeline.start
        const after = parseDay(options.endDate) !== null && range.start > timeline.end
        if (before || after) notify(labels.outsidePeriod)
    }

    /** 今日を見せる。期間の外なら、近い側の端を見せて、そう伝える。 */
    const showToday = () => {
        const { today, timeline, labels } = view()
        reveal({ type: "date", day: today })
        if (today < timeline.start || today > timeline.end) notify(labels.outsidePeriod)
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
        if (!task || !editable) return
        if (can("taskEdit", { task })) patch({ editing: { taskId, columnId } })
        else explainLock(task)
    }

    /** 落とす先に入ったときの親。 */
    const parentAt = (targetId: string, position: DropPosition): string | null =>
        position === "inside" ? targetId : (view().tree.byId.get(targetId)?.parentId ?? null)

    /** 行を足して、そのまま名前の入力に入る。 */
    const addTask = (place?: { targetId: string; position: DropPosition }) => {
        const { data, tree, can, labels, selection } = view()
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
            const added = { before: data, selection }
            patch({ editing: { taskId: task.id, columnId: "name", added } })
        }
    }

    /** 行を足した直後のままで、ほかの変更が入っていないか。 */
    const isJustAdded = ({ before }: AddedRow): boolean => {
        const { data, state } = view()
        const { entries } = state.history
        const previous = entries[historyPosition(entries, data) - 1]
        return previous !== undefined && sameData(previous, before)
    }

    /** 入力をやめる。discard で、足したばかりの行も取り消す。 */
    const cancelEditing = (discard = false) => {
        const { data, tree, can, state } = view()
        const { editing } = state
        patch({ editing: null })
        const task = taskOf(view(), editing?.taskId)
        if (!discard || !editing?.added || !task || !can("taskDelete", { task })) return
        const { added } = editing
        const next = isJustAdded(added)
            ? commit(added.before, "task.delete", task.id, 2)
            : commit(removeTask(data, tree, task.id), "task.delete", task.id)
        if (next === null) select(added.selection)
    }

    /**
     * 入力欄の文字を反映する。受け付けなければ、理由を伝える。
     * leaving は、欄の外を押すなどして、入力を終えるとき。
     */
    const submitEditing = (text: string, leaving = false): Rejection => {
        const { state, columns, tree, data, columnContext, can, labels } = view()
        const { editing } = state
        const node = editing && tree.byId.get(editing.taskId)
        const column = columns.find(({ id }) => id === editing?.columnId)
        if (!node || !column?.parse) return null
        const refuse = (reason: string): Rejection => {
            notify(reason)
            if (leaving) keepNotice()
            return reason
        }
        const context = columnContext(node)
        // 文字が同じなら変更ではない。parse は新しいオブジェクトを返すので、結果では見分けられない。
        if (text === String(column.value?.(context) ?? "")) {
            patch({ editing: null })
            return null
        }
        // 入力している間に、編集を止められていることがある。
        if (!can("taskEdit", { task: node.task })) return refuse(labels.errorReadOnly)
        const result = column.parse(text, context)
        if (typeof result === "string") return refuse(result)
        const tasks = upsert(data.tasks, { ...node.task, ...result, id: node.task.id })
        const next = tasks === data.tasks ? data : { ...data, tasks }
        // 足した行に名前を付けるまでを、1 回で元に戻せるようにする。
        const replaced = editing.added && isJustAdded(editing.added) ? 1 : 0
        const rejected = commit(next, "task.update", node.task.id, replaced)
        if (rejected === null) patch({ editing: null })
        else if (rejected && leaving) keepNotice()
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
        else explainLock(taskOf(view(), id))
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
                    (bars.byTask.get(task.id)?.bars ?? []).every(({ bar }) =>
                        can("barDelete", { bar, task }),
                    ),
            )
        )
    }

    const deleteTask = async (id: string) => {
        const task = taskOf(view(), id)
        if (!task) return
        if (!canDeleteTask(id)) {
            // 行そのものは消せるのに断るのは、中に編集できないものがあるとき。
            if (view().can("taskDelete", { task })) notify(view().labels.errorDeleteLocked)
            else explainLock(task)
            return
        }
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
        // 初めから重なっているバーも、場所を変えない編集はできるようにする。
        const placed = exceptId === undefined ? undefined : bars.byId.get(exceptId)
        if (placed && isSamePlace(placed, taskId, range)) return null
        return hasOverlap(bars, taskId, range, exceptId) ? labels.errorOverlap : null
    }

    /** そのバーを保存できない理由。 */
    const barError = (bar: GanttBar, isNew: boolean): Rejection => {
        const { data, labels } = view()
        const current = isNew ? undefined : data.bars.find(({ id }) => id === bar.id)
        const task = taskOf(view(), bar.taskId)
        // 編集画面を開いている間に、外で消されていることがある。
        if (!task || (!isNew && !current)) return labels.errorGone
        if (task.readOnly && current?.taskId !== bar.taskId) return labels.errorReadOnly
        const range = barRange(bar)
        if (!range) return labels.errorDate
        const reversed = !bar.milestone && bar.end !== undefined && bar.end < bar.start
        if (reversed) return labels.errorDates
        return overlapError(bar.taskId, range, bar.id)
    }

    const commitBar = (bar: GanttBar, isNew: boolean): Rejection => {
        const { data } = view()
        const bars = upsert(data.bars, bar)
        const next = bars === data.bars ? data : { ...data, bars }
        return commit(next, isNew ? "bar.add" : "bar.update", bar.id)
    }

    /** 編集画面を通さない変更。受け付けなければ、理由を画面に出す。 */
    const applyBar = (bar: GanttBar, isNew: boolean): boolean => {
        const error = barError(bar, isNew)
        if (error !== null) {
            notify(error)
            return false
        }
        return commitBar(bar, isNew) === null
    }

    /** 置いたバーを見える位置に出す。 */
    const showPlaced = (id: string, range: DayRange) => {
        reveal({ type: "bar", id })
        tellOutside(range)
    }

    /** バーを足せるか。隠している間は、足しても見えないので断る。 */
    const canShowBar = (): boolean => {
        const { showBars, labels } = view()
        if (!showBars) notify(labels.barsHidden)
        return showBars
    }

    /** 新しいバーを作る。編集画面があれば、保存するまで足さない。 */
    const createBar = (taskId: string, range: DayRange) => {
        const { can, options } = view()
        const task = taskOf(view(), taskId)
        if (!task) return
        if (!can("barCreate", { task })) {
            explainLock(task)
            return
        }
        if (!canShowBar()) return
        const bar = withRange({ id: createId("bar"), taskId, start: "", end: "" }, range)
        if (options.components?.BarEditor !== null) {
            patch({ dialog: { type: "bar", bar, task, isNew: true } })
        } else if (applyBar(bar, true)) {
            select({ type: "bar", id: bar.id })
            showPlaced(bar.id, range)
        }
    }

    /** 場所を指さずにバーを作る。その行の最後のバーの次の日、無ければ今日から始める。 */
    const addBar = (taskId: string) => {
        const { bars, timeline, today } = view()
        const own = bars.byTask.get(taskId)?.bars
        // 最後のバーが期間の終わりまであれば、期間の外になる。重ねて置くよりは分かりやすい。
        const day = own
            ? own.reduce((next, { end }) => Math.max(next, end + 1), timeline.start)
            : clamp(today, timeline.start, timeline.end)
        const { start, end } = timeline.columnAt(timeline.xOf(day))
        createBar(taskId, { start: Math.max(start, day), end: Math.max(end, day) })
    }

    const openBar = (id: string) => {
        const { bars, can, options } = view()
        const bar = bars.byId.get(id)?.bar
        const task = taskOf(view(), bar?.taskId)
        if (!bar || !task || options.components?.BarEditor === null) return
        if (!can("barEdit", { task, bar })) {
            explainLock(task, bar)
            return
        }
        patch({ dialog: { type: "bar", bar, task, isNew: false } })
    }

    const saveBar = (bar: GanttBar, isNew: boolean): Rejection => {
        const { bars, can, labels } = view()
        const placed = bars.byId.get(bar.id)
        const error = barError(bar, isNew)
        if (error !== null) return error
        // 編集画面を開いている間に、編集を止められていることがある。
        const current = placed?.bar ?? bar
        const allowed = isNew
            ? can("barCreate", { task: taskOf(view(), bar.taskId) })
            : can("barEdit", { task: taskOf(view(), current.taskId), bar: current })
        if (!allowed) return labels.errorReadOnly
        const rejected = commitBar(bar, isNew)
        if (rejected !== null) return rejected
        select({ type: "bar", id: bar.id })
        const range = barRange(bar)
        const moved = range && !(placed && isSamePlace(placed, bar.taskId, range))
        if (moved) showPlaced(bar.id, range)
        return null
    }

    const placeBar = (id: string, range: DayRange, taskId?: string) => {
        const placed = view().bars.byId.get(id)
        if (!placed) return
        const { bar } = placed
        const target = taskId ?? bar.taskId
        if (isSamePlace(placed, target, range)) return
        const task = taskOf(view(), target)
        if (task?.readOnly) explainLock(task)
        else applyBar({ ...withRange(bar, range), taskId: target }, false)
    }

    /** 消せるなら、そのバー。 */
    const deletableBar = (id: string): GanttBar | undefined => {
        const { bars, can } = view()
        const bar = bars.byId.get(id)?.bar
        return bar && can("barDelete", { bar, task: taskOf(view(), bar.taskId) }) ? bar : undefined
    }

    const deleteBar = async (id: string): Promise<boolean> => {
        if (!deletableBar(id)) {
            const kept = view().bars.byId.get(id)?.bar
            explainLock(taskOf(view(), kept?.taskId), kept)
            return false
        }
        if (!(await confirmDelete("other"))) return false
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
        patch({ copied: bar, linking: null })
        notify(labels.copied)
    }

    const canPaste = (taskId: string, source: GanttBar): boolean => {
        const task = taskOf(view(), taskId)
        return task !== undefined && !task.readOnly && view().can("barCopy", { task, bar: source })
    }

    /** コピーを、同じ日数で start から始まるように置く。 */
    const pasteBar = (source: GanttBar, taskId: string, start: number) => {
        const range = barRange(source)
        if (!range) return
        if (!canPaste(taskId, source)) {
            explainLock(taskOf(view(), taskId))
            return
        }
        if (!canShowBar()) return
        const copy = compact({ ...source, id: createId("bar"), taskId, readOnly: undefined })
        const placed = { start, end: start + range.end - range.start }
        const bar = withRange(copy, placed)
        if (!applyBar(bar, true)) return
        select({ type: "bar", id: bar.id })
        showPlaced(bar.id, placed)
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

    /** 矢印を足す。type が null なのは、使える種類が無かったとき。 */
    const connect = (from: string, to: string, type: GanttLinkType | null): boolean => {
        const { data, bars, can, labels } = view()
        const bar = bars.byId.get(from)?.bar
        if (!bar || !can("linkCreate", { bar, task: taskOf(view(), bar.taskId) })) return false
        const error = linkError(from, to)
        if (error !== null || type === null) {
            notify(error ?? labels.errorLinkType)
            return false
        }
        const link: GanttLink = { id: createId("link"), from, to, type }
        const links = [...(data.links ?? []), link]
        return commit({ ...data, links }, "link.add", link.id) === null
    }

    /** ドラッグせずに矢印を引く。この後に選んだバーが、つなぐ先になる。 */
    const startLink = (id: string) => {
        select({ type: "bar", id })
        patch({ linking: id, copied: null, notice: null })
    }

    /** つなぐ先を決める。つなげなければ、別のバーを選び直せるように続ける。 */
    const finishLink = (to: string) => {
        const { state, bars, linkTypes } = view()
        const { linking } = state
        if (linking === null || linking === to) return
        const type = pickLinkType(linkTypes, defaultSide(linkTypes), "start")
        if (!bars.byId.has(linking) || connect(linking, to, type)) patch({ linking: null })
    }

    const findLink = (id: string) => view().data.links?.find((link) => link.id === id)

    const canDeleteLink = (id: string): boolean => {
        const link = findLink(id)
        return link !== undefined && view().can("linkDelete", linkTarget(view(), link))
    }

    const setLinkType = (id: string, type: GanttLinkType) => {
        const { data, can } = view()
        const link = findLink(id)
        if (!link || !can("linkCreate", linkTarget(view(), link))) return
        const links = upsert(data.links ?? [], { ...link, type })
        if (links !== data.links) commit({ ...data, links }, "link.update", id)
    }

    const deleteLink = async (id: string) => {
        if (!canDeleteLink(id) || !(await confirmDelete("other")) || !canDeleteLink(id)) return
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
        if (!can("eventEdit", { event }) || options.components?.EventEditor === null) return
        patch({ dialog: { type: "event", event, isNew: false } })
    }

    const findEvent = (id: string) => view().data.events?.find((event) => event.id === id)

    const canDeleteEvent = (id: string): boolean => {
        const event = findEvent(id)
        return event !== undefined && view().can("eventEdit", { event })
    }

    const saveEvent = (event: GanttEvent, isNew: boolean): Rejection => {
        const { data, labels, can } = view()
        const current = isNew ? undefined : findEvent(event.id)
        if (!isNew && !current) return labels.errorGone
        if (!can("eventEdit", { event: current })) return labels.errorReadOnly
        if (!event.title.trim()) return labels.errorRequired
        const day = parseDay(event.date)
        if (day === null) return labels.errorDate
        const events = upsert(data.events ?? [], event)
        const next = events === data.events ? data : { ...data, events }
        const rejected = commit(next, isNew ? "event.add" : "event.update", event.id)
        if (rejected === null && current?.date !== event.date) {
            reveal({ type: "date", day, ifHidden: true })
            tellOutside({ start: day, end: day })
        }
        return rejected
    }

    const deleteEvent = async (id: string): Promise<boolean> => {
        if (!canDeleteEvent(id) || !(await confirmDelete("other")) || !canDeleteEvent(id)) {
            return false
        }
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
        explainLock,
        clearNotice: () => patch({ notice: null }),
        select,
        reveal,
        showToday,
        setScale: (scale: GanttScale) => setOwn("scale", scale, view().options.onScaleChange),
        setMode: (mode: GanttMode) => {
            patch({ notice: null, copied: null, linking: null })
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
        cancelEditing,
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
        addBar,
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
        startLink,
        finishLink,
        cancelLink: () => patch({ linking: null, notice: null }),
        setLinkType,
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
