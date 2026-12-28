import type { GanttTask } from "../types"

export type TaskNode = {
    task: GanttTask
    /** 0 が最上位。 */
    depth: number
    /** 実際の親。いない親を指しているときは null。 */
    parentId: string | null
    childIds: string[]
    /** nodes の中の位置と、自分を含めた子孫の数。 */
    index: number
    size: number
}

export type TaskTree = {
    /** 表示する順（親の直後に子が続く）。 */
    nodes: TaskNode[]
    byId: ReadonlyMap<string, TaskNode>
    rootIds: string[]
}

/**
 * parentId から木を作る。
 * 親のいない行と、親子が輪になった行は最上位に置く。データが誤っていても、行を隠さないため。
 */
export const buildTree = (tasks: GanttTask[]): TaskTree => {
    const byId = new Map<string, TaskNode>()
    for (const task of tasks) {
        if (byId.has(task.id)) continue
        byId.set(task.id, { task, depth: 0, parentId: null, childIds: [], index: -1, size: 1 })
    }
    const rootIds: string[] = []
    for (const [id, node] of byId) {
        const parent = node.task.parentId ? byId.get(node.task.parentId) : undefined
        if (parent && parent !== node) {
            node.parentId = parent.task.id
            parent.childIds.push(id)
        } else {
            rootIds.push(id)
        }
    }

    const nodes: TaskNode[] = []
    // 深い階層でもスタックがあふれないよう、再帰を使わない。
    const visit = (rootId: string) => {
        const stack = [{ id: rootId, depth: 0 }]
        for (let next = stack.pop(); next; next = stack.pop()) {
            const node = byId.get(next.id)
            if (!node || node.index >= 0) continue
            node.index = nodes.length
            node.depth = next.depth
            nodes.push(node)
            for (const id of node.childIds.toReversed()) stack.push({ id, depth: next.depth + 1 })
        }
    }
    rootIds.forEach(visit)
    // ここまでで訪れていないのは輪の中の行。見つけた行で輪を切り、最上位にする。
    for (const [id, node] of byId) {
        if (node.index >= 0) continue
        const parent = byId.get(node.parentId as string) as TaskNode
        parent.childIds = parent.childIds.filter((childId) => childId !== id)
        node.parentId = null
        rootIds.push(id)
        visit(id)
    }
    // 後ろから見れば、子の数が先にそろう。
    for (const node of nodes.toReversed()) {
        const parent = node.parentId === null ? undefined : byId.get(node.parentId)
        if (parent) parent.size += node.size
    }
    return { nodes, byId, rootIds }
}

/** たたまれた行の子孫を除いた、画面に出る行。 */
export const visibleNodes = (tree: TaskTree, collapsed: ReadonlySet<string>): TaskNode[] => {
    if (collapsed.size === 0) return tree.nodes
    const visible: TaskNode[] = []
    for (let i = 0; i < tree.nodes.length;) {
        const node = tree.nodes[i] as TaskNode
        visible.push(node)
        i += collapsed.has(node.task.id) ? node.size : 1
    }
    return visible
}

/** 行と、その子孫。行が無ければ空。 */
export const subtree = (tree: TaskTree, id: string): TaskNode[] => {
    const node = tree.byId.get(id)
    return node ? tree.nodes.slice(node.index, node.index + node.size) : []
}

/** 近い順の先祖。 */
export const ancestorIds = (tree: TaskTree, id: string): string[] => {
    const ids: string[] = []
    for (let node = tree.byId.get(id); node?.parentId; node = tree.byId.get(node.parentId)) {
        ids.push(node.parentId)
    }
    return ids
}

/** 同じ親を持つ行（自分を含む）。 */
export const siblingIds = (tree: TaskTree, id: string): string[] => {
    const parentId = tree.byId.get(id)?.parentId
    return parentId ? (tree.byId.get(parentId)?.childIds ?? []) : tree.rootIds
}
