import type { DropPosition } from "./operations"
import { ancestorIds, siblingIds, subtreeIds, type TaskNode, type TaskTree } from "./tree"

export type DropTarget = {
    targetId: string
    position: DropPosition
    /** 挿入線を引く、行の境目の番号。position が "inside" のときは対象の行番号。 */
    line: number
}

/**
 * 行のドラッグ先を決める。
 * @param offset 行の並びの上端からの位置（行の高さを 1 とする）
 */
export const findDrop = (
    tree: TaskTree,
    rows: TaskNode[],
    movingId: string,
    offset: number,
    scope: "any" | "siblings",
): DropTarget | null => {
    const last = rows[rows.length - 1]
    if (!last) return null
    const moving = new Set(subtreeIds(tree, movingId))
    const index = Math.max(0, Math.floor(offset))
    const rowOf = (id: string) => rows.findIndex((row) => row.task.id === id)
    /** 見えている子孫まで含めた、行の下の境目。 */
    const bottomOf = (id: string) => {
        const row = rowOf(id)
        const depth = rows[row]?.depth ?? 0
        let end = row + 1
        while (end < rows.length && (rows[end] as TaskNode).depth > depth) end++
        return end
    }

    if (scope === "siblings") {
        const siblings = new Set(siblingIds(tree, movingId))
        const hovered = (rows[index] ?? last).task.id
        const targetId = [hovered, ...ancestorIds(tree, hovered)].find((id) => siblings.has(id))
        if (!targetId || moving.has(targetId)) return null
        const top = rowOf(targetId)
        const bottom = bottomOf(targetId)
        return offset < (top + bottom) / 2
            ? { targetId, position: "before", line: top }
            : { targetId, position: "after", line: bottom }
    }

    const row = rows[index]
    if (!row) {
        // 一覧の下へ落としたら、最上位の末尾にする。
        const targetId = tree.rootIds.filter((id) => id !== movingId).at(-1)
        return targetId ? { targetId, position: "after", line: rows.length } : null
    }
    const id = row.task.id
    if (moving.has(id)) return null
    const fraction = offset - index
    if (fraction < 0.25) return { targetId: id, position: "before", line: index }
    if (fraction <= 0.75) return { targetId: id, position: "inside", line: index }
    // 開いている親の下端は「最初の子の前」にあたる。
    const next = rows[index + 1]
    if (next?.parentId === id) {
        if (moving.has(next.task.id)) return null
        return { targetId: next.task.id, position: "before", line: index + 1 }
    }
    return { targetId: id, position: "after", line: index + 1 }
}
