import type {
    EntityDiff,
    GanttBar,
    GanttData,
    GanttDiff,
    GanttEntityKind,
    GanttTask,
} from "../types"
import { subtree, type TaskTree } from "./tree"

/**
 * データの書き換え。元のデータは変えず、新しいデータを返す。
 * 何も変わらないときは、渡されたデータをそのまま返す（呼び出し側は === で判定できる）。
 */

export type DropPosition = "before" | "after" | "inside"
export type CreateId = (kind: GanttEntityKind) => string

type Entity = { id: string }

const sameFields = (a: object, b: object): boolean => {
    const keys = Object.keys(a)
    return (
        keys.length === Object.keys(b).length &&
        keys.every((key) => Object.is(a[key as never], b[key as never]))
    )
}

/** 値が undefined の項目は、項目ごと無くす。 */
export const compact = <T extends object>(item: T): T =>
    Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined)) as T

/** 同じ id があれば入れ替え、無ければ末尾に足す。 */
export const upsert = <T extends Entity>(list: T[], item: T): T[] => {
    const next = compact(item)
    const index = list.findIndex(({ id }) => id === item.id)
    if (index < 0) return [...list, next]
    return sameFields(compact(list[index] as T), next) ? list : list.with(index, next)
}

const treeTasks = (tree: TaskTree): GanttTask[] => tree.nodes.map(({ task }) => task)

/** 同じ id が先にあるため、画面に出ていない行。並べ直すときに失わないよう、末尾に残す。 */
const hiddenTasks = (data: GanttData, tree: TaskTree): GanttTask[] =>
    data.tasks.filter((task) => tree.byId.get(task.id)?.task !== task)

/** tasks（親の直後に子が続く並び）の、target の前・後・最後の子の位置に block を入れる。 */
const insertBlock = (
    tree: TaskTree,
    tasks: GanttTask[],
    block: GanttTask[],
    targetId: string,
    position: DropPosition,
): GanttTask[] => {
    const inTarget = new Set(subtree(tree, targetId).map(({ task }) => task.id))
    const index =
        position === "before"
            ? tasks.findIndex(({ id }) => id === targetId)
            : tasks.findLastIndex(({ id }) => inTarget.has(id)) + 1
    return tasks.toSpliced(index, 0, ...block)
}

const parentFor = (tree: TaskTree, targetId: string, position: DropPosition): string | null =>
    position === "inside" ? targetId : (tree.byId.get(targetId)?.parentId ?? null)

const withParent = (task: GanttTask, parentId: string | null): GanttTask => {
    if ((task.parentId ?? null) === parentId) return task
    return compact({ ...task, parentId: parentId ?? undefined })
}

/** 行を足す。place が無ければ最上位の末尾。 */
export const insertTask = (
    data: GanttData,
    tree: TaskTree,
    task: GanttTask,
    place?: { targetId: string; position: DropPosition },
): GanttData => {
    if (!place || !tree.byId.has(place.targetId)) {
        return { ...data, tasks: [...data.tasks, task] }
    }
    const { targetId, position } = place
    const added = withParent(task, parentFor(tree, targetId, position))
    const tasks = insertBlock(tree, treeTasks(tree), [added], targetId, position)
    return { ...data, tasks: [...tasks, ...hiddenTasks(data, tree)] }
}

/** 行を子孫ごと移す。自分や子孫の中へは移せない。 */
export const moveTask = (
    data: GanttData,
    tree: TaskTree,
    id: string,
    targetId: string,
    position: DropPosition,
): GanttData => {
    const block = subtree(tree, id).map(({ task }) => task)
    const moving = new Set(block.map((task) => task.id))
    const [root, ...children] = block
    if (!root || moving.has(targetId) || !tree.byId.has(targetId)) return data
    const moved = withParent(root, parentFor(tree, targetId, position))
    const before = treeTasks(tree)
    const rest = before.filter((task) => !moving.has(task.id))
    const tasks = insertBlock(tree, rest, [moved, ...children], targetId, position)
    if (tasks.every((task, i) => task === before[i])) return data
    return { ...data, tasks: [...tasks, ...hiddenTasks(data, tree)] }
}

/**
 * 行を、子孫・そのバー・内側どうしの矢印ごと複製し、元の直後に置く。
 * 編集禁止は写さない。写すと、名前を変えることも消すこともできない行ができてしまう。
 */
export const duplicateTask = (
    data: GanttData,
    tree: TaskTree,
    id: string,
    name: string,
    createId: CreateId,
): { data: GanttData; id: string } | null => {
    const nodes = subtree(tree, id)
    if (nodes.length === 0) return null
    const taskIds = new Map(nodes.map(({ task }) => [task.id, createId("task")]))
    const newId = taskIds.get(id) as string
    const copies = nodes.map(({ task }): GanttTask => {
        const id = taskIds.get(task.id) as string
        const copy = compact({ ...task, id, readOnly: undefined })
        if (id === newId) return { ...copy, name }
        return { ...copy, parentId: taskIds.get(task.parentId as string) }
    })
    const barIds = new Map<string, string>()
    const bars = data.bars.flatMap((bar) => {
        const taskId = taskIds.get(bar.taskId)
        if (taskId === undefined) return []
        const barId = createId("bar")
        barIds.set(bar.id, barId)
        return [compact({ ...bar, id: barId, taskId, readOnly: undefined })]
    })
    const links = (data.links ?? []).flatMap((link) => {
        const from = barIds.get(link.from)
        const to = barIds.get(link.to)
        return from && to ? [{ ...link, id: createId("link"), from, to }] : []
    })
    return {
        id: newId,
        data: {
            ...data,
            tasks: [
                ...insertBlock(tree, treeTasks(tree), copies, id, "after"),
                ...hiddenTasks(data, tree),
            ],
            bars: [...data.bars, ...bars],
            ...(data.links && { links: [...data.links, ...links] }),
        },
    }
}

/** バーを消す。つながる矢印も消える。 */
export const deleteBars = (data: GanttData, isTarget: (bar: GanttBar) => boolean): GanttData => {
    const gone = new Set(data.bars.filter(isTarget).map(({ id }) => id))
    if (gone.size === 0) return data
    return {
        ...data,
        bars: data.bars.filter(({ id }) => !gone.has(id)),
        ...(data.links && {
            links: data.links.filter(({ from, to }) => !gone.has(from) && !gone.has(to)),
        }),
    }
}

/** 行を、子孫とそのバーごと消す。 */
export const deleteTask = (data: GanttData, tree: TaskTree, id: string): GanttData => {
    const gone = new Set(subtree(tree, id).map(({ task }) => task.id))
    if (gone.size === 0) return data
    const next = deleteBars(data, (bar) => gone.has(bar.taskId))
    return { ...next, tasks: data.tasks.filter((task) => !gone.has(task.id)) }
}

/** 中の配列がどれも同じか。アプリが包みだけを作り直しても、同じデータとみなすために使う。 */
export const sameData = (a: GanttData, b: GanttData): boolean =>
    a === b ||
    (a.tasks === b.tasks && a.bars === b.bars && a.links === b.links && a.events === b.events)

export const removeById = <T extends Entity>(list: T[], id: string): T[] =>
    list.some((item) => item.id === id) ? list.filter((item) => item.id !== id) : list

export type MoveStep = "up" | "down" | "indent" | "outdent"

/** 行を 1 段だけ動かすときの行き先。動けなければ null。 */
export const stepTarget = (
    tree: TaskTree,
    id: string,
    step: MoveStep,
): { targetId: string; position: DropPosition } | null => {
    const node = tree.byId.get(id)
    if (!node) return null
    if (step === "outdent") {
        return node.parentId ? { targetId: node.parentId, position: "after" } : null
    }
    const siblings = node.parentId ? (tree.byId.get(node.parentId)?.childIds ?? []) : tree.rootIds
    const targetId = siblings[siblings.indexOf(id) + (step === "down" ? 1 : -1)]
    if (targetId === undefined) return null
    const position = { up: "before", down: "after", indent: "inside" } as const
    return { targetId, position: position[step] }
}

// ---------------------------------------------------------------------------
// 差分
// ---------------------------------------------------------------------------

const diffList = <T extends Entity>(before: T[] = [], after: T[] = []): EntityDiff<T> => {
    if (before === after) return { added: [], updated: [], removed: [] }
    const old = new Map(before.map((item) => [item.id, item]))
    const kept = new Set(after.map((item) => item.id))
    return {
        added: after.filter((item) => !old.has(item.id)),
        updated: after.filter((item) => {
            const previous = old.get(item.id)
            return previous !== undefined && previous !== item && !sameFields(previous, item)
        }),
        removed: before.filter((item) => !kept.has(item.id)),
    }
}

/** 2 つのデータの差を求める。 */
export const diffGanttData = (before: GanttData, after: GanttData): GanttDiff => {
    const tasks = diffList(before.tasks, after.tasks)
    const removed = new Set(tasks.removed.map(({ id }) => id))
    // 消した行を除き、足した行を末尾に付けた並び。これと同じなら、並びを送る必要は無い。
    const expected = [...before.tasks.filter(({ id }) => !removed.has(id)), ...tasks.added]
    const moved = after.tasks.some(({ id }, i) => id !== expected[i]?.id)
    return {
        tasks: { ...tasks, order: moved ? after.tasks.map(({ id }) => id) : null },
        bars: diffList(before.bars, after.bars),
        links: diffList(before.links, after.links),
        events: diffList(before.events, after.events),
    }
}
