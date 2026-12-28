import type { RowLayout } from "./layout"
import type { DropPosition } from "./operations"
import { ancestorIds, subtree, type TaskTree } from "./tree"

export type DropTarget = {
    targetId: string
    position: DropPosition
    /** 挿入線を引く高さ。position が "inside" のときは対象の行の上端。 */
    y: number
    /** 入る先の深さ。 */
    depth: number
}

/**
 * 行をドラッグしたときの、落とす先を決める。
 *
 * 行の上の方なら前、下の方なら後、真ん中なら子になる。
 * その親の下へ移せない（canEnter が false）ときは、移せる先祖の前後を探す。
 */
export const findDrop = (
    tree: TaskTree,
    layout: RowLayout,
    movingId: string,
    y: number,
    canEnter: (parentId: string | null) => boolean,
): DropTarget | null => {
    const moving = new Set(subtree(tree, movingId).map(({ task }) => task.id))
    const row = layout.at(Math.max(0, y))
    if (!row) {
        // 一覧の下の余白は、最上位の末尾。
        const targetId = tree.rootIds.findLast((id) => id !== movingId)
        if (targetId === undefined || !canEnter(null)) return null
        return { targetId, position: "after", y: layout.height, depth: 0 }
    }
    const { node } = row
    const { id } = node.task
    if (moving.has(id)) return null

    const fraction = (y - row.top) / row.height
    const inside: DropTarget | null = canEnter(id)
        ? { targetId: id, position: "inside", y: row.top, depth: node.depth + 1 }
        : null
    if (inside && fraction >= 0.25 && fraction <= 0.75) return inside

    /** 見えている子孫まで含めた、行の下端。 */
    const bottomOf = (index: number, depth: number): number => {
        let last = index
        while ((layout.rows[last + 1]?.node.depth ?? -1) > depth) last++
        const { top, height } = layout.rows[last] ?? row
        return top + height
    }

    for (const candidateId of [id, ...ancestorIds(tree, id)]) {
        if (moving.has(candidateId)) return null
        const candidate = layout.find(candidateId)
        if (!candidate || !canEnter(candidate.node.parentId)) continue
        const { depth } = candidate.node
        const bottom = bottomOf(candidate.index, depth)
        const self = candidateId === id
        const upper = self ? fraction < 0.5 : y < (candidate.top + bottom) / 2
        if (upper) return { targetId: candidateId, position: "before", y: candidate.top, depth }
        // 開いている親のすぐ下は、「最初の子の前」にあたる。
        const next = layout.rows[row.index + 1]?.node
        if (self && inside && next?.parentId === id) {
            if (moving.has(next.task.id)) return null
            const top = row.top + row.height
            return { targetId: next.task.id, position: "before", y: top, depth: next.depth }
        }
        return { targetId: candidateId, position: "after", y: bottom, depth }
    }
    return inside
}
