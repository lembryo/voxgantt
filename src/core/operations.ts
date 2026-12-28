import type {
    EntityDiff,
    GanttBar,
    GanttData,
    GanttDataDiff,
    GanttEvent,
    GanttLink,
    GanttTask,
} from "../types"
import { buildTree, subtreeIds } from "./tree"

/**
 * データの変更。どれも元のデータを書き換えず、新しいデータを返す。
 * 変えるものが無ければ、受け取ったデータをそのまま返す。
 */

export type DropPosition = "before" | "after" | "inside"

const hasChanges = <T extends object>(current: T, patch: Partial<T>): boolean =>
    (Object.keys(patch) as (keyof T)[]).some((key) => !Object.is(current[key], patch[key]))

const patchItem = <T extends { id: string }>(
    items: T[],
    id: string,
    patch: Partial<T>,
): T[] | null => {
    const current = items.find((item) => item.id === id)
    if (!current || !hasChanges(current, patch)) return null
    return items.map((item) => (item === current ? { ...item, ...patch, id } : item))
}

/** 丸ごと置き換えるための差分。next に無い項目は undefined にして消す。 */
export const replacement = <T extends object>(current: T | undefined, next: T): T => ({
    ...(Object.fromEntries(Object.keys(current ?? {}).map((key) => [key, undefined])) as T),
    ...next,
})

/** 行を足す。afterId の直後（子孫がいればその後ろ）、無ければ親の先頭か末尾に入る。 */
export const addTask = (
    data: GanttData,
    task: GanttTask,
    place: { afterId?: string; first?: boolean } = {},
): GanttData => {
    const tree = buildTree(data.tasks)
    const tasks = tree.nodes.map((node) => node.task)
    const indexOf = (id: string) => tasks.findIndex((t) => t.id === id)
    let index = tasks.length
    if (place.afterId && tree.byId.has(place.afterId)) {
        index = indexOf(place.afterId) + subtreeIds(tree, place.afterId).length
    } else if (task.parentId && tree.byId.has(task.parentId)) {
        const size = place.first ? 1 : subtreeIds(tree, task.parentId).length
        index = indexOf(task.parentId) + size
    }
    tasks.splice(index, 0, task)
    return { ...data, tasks }
}

export const updateTask = (data: GanttData, id: string, patch: Partial<GanttTask>): GanttData => {
    const tasks = patchItem(data.tasks, id, patch)
    return tasks ? { ...data, tasks } : data
}

/** 行と、その子孫・バー・バーにつながる矢印を消す。 */
export const removeTask = (data: GanttData, id: string): GanttData => {
    const ids = new Set(subtreeIds(buildTree(data.tasks), id))
    if (ids.size === 0) return data
    const barIds = new Set(data.bars.filter((bar) => ids.has(bar.taskId)).map((bar) => bar.id))
    return {
        ...data,
        tasks: data.tasks.filter((task) => !ids.has(task.id)),
        bars: data.bars.filter((bar) => !barIds.has(bar.id)),
        ...(data.links && {
            links: data.links.filter((link) => !barIds.has(link.from) && !barIds.has(link.to)),
        }),
    }
}

/** 行を子孫・バーごと複製し、元の行の後ろに置く。内側どうしの矢印も複製する。 */
export const duplicateTask = (
    data: GanttData,
    id: string,
    createId: (kind: "task" | "bar" | "link") => string,
    rename: (name: string) => string,
): { data: GanttData; id: string } | null => {
    const tree = buildTree(data.tasks)
    const ids = subtreeIds(tree, id)
    if (ids.length === 0) return null
    const taskIds = new Map(ids.map((old) => [old, createId("task")]))
    const copies = ids.map((old): GanttTask => {
        const task = tree.byId.get(old)?.task as GanttTask
        const copy = { ...task, id: taskIds.get(old) as string }
        return old === id
            ? { ...copy, name: rename(task.name) }
            : { ...copy, parentId: taskIds.get(task.parentId as string) }
    })
    const barIds = new Map<string, string>()
    const bars = data.bars.flatMap((bar): GanttBar[] => {
        const taskId = taskIds.get(bar.taskId)
        if (!taskId) return []
        const newId = createId("bar")
        barIds.set(bar.id, newId)
        return [{ ...bar, id: newId, taskId }]
    })
    const links = (data.links ?? []).flatMap((link): GanttLink[] => {
        const from = barIds.get(link.from)
        const to = barIds.get(link.to)
        return from && to ? [{ ...link, id: createId("link"), from, to }] : []
    })
    const tasks = tree.nodes.map((node) => node.task)
    tasks.splice(tasks.findIndex((task) => task.id === id) + ids.length, 0, ...copies)
    return {
        id: taskIds.get(id) as string,
        data: {
            ...data,
            tasks,
            bars: [...data.bars, ...bars],
            ...(links.length > 0 && { links: [...(data.links ?? []), ...links] }),
        },
    }
}

/** 行を子孫ごと移す。自分の子孫の中へは移せない。 */
export const moveTask = (
    data: GanttData,
    id: string,
    targetId: string,
    position: DropPosition,
): GanttData => {
    const tree = buildTree(data.tasks)
    const moving = tree.byId.get(id)
    const target = tree.byId.get(targetId)
    if (!moving || !target) return data
    const ids = new Set(subtreeIds(tree, id))
    if (ids.has(targetId)) return data

    const parentId = position === "inside" ? targetId : target.parentId
    const all = tree.nodes.map((node) => node.task)
    const block = all.filter((task) => ids.has(task.id))
    const rest = all.filter((task) => !ids.has(task.id))
    const targetIndex = rest.findIndex((task) => task.id === targetId)
    const targetSize = subtreeIds(tree, targetId).filter((other) => !ids.has(other)).length
    const index = position === "before" ? targetIndex : targetIndex + targetSize
    if (moving.parentId !== parentId) block[0] = { ...moving.task, parentId }
    const tasks = [...rest.slice(0, index), ...block, ...rest.slice(index)]
    return tasks.every((task, i) => task === all[i]) ? data : { ...data, tasks }
}

export const addBar = (data: GanttData, bar: GanttBar): GanttData => ({
    ...data,
    bars: [...data.bars, bar],
})

export const updateBar = (data: GanttData, id: string, patch: Partial<GanttBar>): GanttData => {
    const bars = patchItem(data.bars, id, patch)
    return bars ? { ...data, bars } : data
}

/** バーと、つながる矢印を消す。 */
export const removeBar = (data: GanttData, id: string): GanttData => {
    if (!data.bars.some((bar) => bar.id === id)) return data
    return {
        ...data,
        bars: data.bars.filter((bar) => bar.id !== id),
        ...(data.links && {
            links: data.links.filter((link) => link.from !== id && link.to !== id),
        }),
    }
}

export const addLink = (data: GanttData, link: GanttLink): GanttData => ({
    ...data,
    links: [...(data.links ?? []), link],
})

export const removeLink = (data: GanttData, id: string): GanttData =>
    data.links?.some((link) => link.id === id)
        ? { ...data, links: data.links.filter((link) => link.id !== id) }
        : data

/** 行事を足す。同じ id があれば書き換える。 */
export const saveEvent = (data: GanttData, event: GanttEvent): GanttData => {
    const events = data.events ?? []
    const current = events.find((e) => e.id === event.id)
    if (!current) return { ...data, events: [...events, event] }
    const patched = patchItem(events, event.id, replacement(current, event))
    return patched ? { ...data, events: patched } : data
}

export const removeEvent = (data: GanttData, id: string): GanttData =>
    data.events?.some((event) => event.id === id)
        ? { ...data, events: data.events.filter((event) => event.id !== id) }
        : data

const diffList = <T extends { id: string }>(before: T[] = [], after: T[] = []): EntityDiff<T> => {
    const old = new Map(before.map((item) => [item.id, item]))
    const now = new Set(after.map((item) => item.id))
    return {
        added: after.filter((item) => !old.has(item.id)),
        updated: after.filter((item) => old.has(item.id) && old.get(item.id) !== item),
        removed: before.filter((item) => !now.has(item.id)),
    }
}

/** 2 つのデータの差。サーバーへ変わった分だけ送るときに使う。 */
export const diffGanttData = (before: GanttData, after: GanttData): GanttDataDiff => {
    const oldIds = new Set(before.tasks.map((task) => task.id))
    const newIds = new Set(after.tasks.map((task) => task.id))
    const order = (tasks: GanttTask[], kept: Set<string>) =>
        buildTree(tasks)
            .nodes.map((node) => node.task.id)
            .filter((id) => kept.has(id))
    const newOrder = order(after.tasks, oldIds)
    return {
        tasks: {
            ...diffList(before.tasks, after.tasks),
            reordered: order(before.tasks, newIds).some((id, i) => id !== newOrder[i]),
        },
        bars: diffList(before.bars, after.bars),
        links: diffList(before.links, after.links),
        events: diffList(before.events, after.events),
    }
}
