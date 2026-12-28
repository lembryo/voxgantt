import type { GanttTask } from "../types"

export type TaskNode = {
    task: GanttTask
    depth: number
    /** 実際の親。存在しない親を指しているときは null。 */
    parentId: string | null
    childIds: string[]
}

export type TaskTree = {
    /** 表示順（親の直後に子が続く）。 */
    nodes: TaskNode[]
    byId: Map<string, TaskNode>
    rootIds: string[]
}

/**
 * parentId から木を作る。
 * 親が見つからない行と、親子が輪になった行は最上位として扱い、行が消えないようにする。
 */
export const buildTree = (tasks: GanttTask[]): TaskTree => {
    const byId = new Map<string, TaskNode>()
    for (const task of tasks) {
        if (!byId.has(task.id)) byId.set(task.id, { task, depth: 0, parentId: null, childIds: [] })
    }
    const rootIds: string[] = []
    for (const node of byId.values()) {
        const parent = node.task.parentId ? byId.get(node.task.parentId) : undefined
        if (parent && parent !== node) {
            node.parentId = parent.task.id
            parent.childIds.push(node.task.id)
        } else {
            rootIds.push(node.task.id)
        }
    }

    const nodes: TaskNode[] = []
    const visited = new Set<string>()
    // 階層が深くてもスタックがあふれないよう、再帰を使わない。
    const visit = (rootId: string) => {
        const stack = [{ id: rootId, depth: 0 }]
        for (let item = stack.pop(); item; item = stack.pop()) {
            const node = byId.get(item.id)
            if (!node || visited.has(item.id)) continue
            visited.add(item.id)
            node.depth = item.depth
            nodes.push(node)
            for (let i = node.childIds.length - 1; i >= 0; i--) {
                stack.push({ id: node.childIds[i] as string, depth: item.depth + 1 })
            }
        }
    }
    rootIds.forEach(visit)
    if (nodes.length < byId.size) {
        for (const [id, node] of byId) {
            if (visited.has(id)) continue
            const parent = node.parentId ? byId.get(node.parentId) : undefined
            if (parent) parent.childIds = parent.childIds.filter((childId) => childId !== id)
            node.parentId = null
            rootIds.push(id)
            visit(id)
        }
    }
    return { nodes, byId, rootIds }
}

/** たたまれた行の子孫を除いた、画面に出る行。 */
export const visibleNodes = (tree: TaskTree, collapsed: ReadonlySet<string>): TaskNode[] => {
    if (collapsed.size === 0) return tree.nodes
    const rows: TaskNode[] = []
    let hiddenBelow = Infinity
    for (const node of tree.nodes) {
        if (node.depth > hiddenBelow) continue
        const closed = collapsed.has(node.task.id) && node.childIds.length > 0
        hiddenBelow = closed ? node.depth : Infinity
        rows.push(node)
    }
    return rows
}

/** id 自身を先頭に、子孫まで含めた id。 */
export const subtreeIds = (tree: TaskTree, id: string): string[] => {
    const start = tree.nodes.findIndex((node) => node.task.id === id)
    if (start < 0) return []
    const depth = (tree.nodes[start] as TaskNode).depth
    const ids = [id]
    for (let i = start + 1; i < tree.nodes.length; i++) {
        const node = tree.nodes[i] as TaskNode
        if (node.depth <= depth) break
        ids.push(node.task.id)
    }
    return ids
}

export const ancestorIds = (tree: TaskTree, id: string): string[] => {
    const ids: string[] = []
    let parentId = tree.byId.get(id)?.parentId ?? null
    while (parentId) {
        ids.push(parentId)
        parentId = tree.byId.get(parentId)?.parentId ?? null
    }
    return ids
}

/** 同じ親を持つ行（自分を含む）。 */
export const siblingIds = (tree: TaskTree, id: string): string[] => {
    const parentId = tree.byId.get(id)?.parentId
    return parentId ? (tree.byId.get(parentId)?.childIds ?? []) : tree.rootIds
}
