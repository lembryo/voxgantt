import type { GanttBar } from "../types"
import { parseDay } from "./dates"
import type { DayRange } from "./timeline"
import type { TaskTree } from "./tree"

/** 日番号と段（同じ行で重なるときの上からの位置）を付けたバー。 */
export type PlacedBar = DayRange & { bar: GanttBar; lane: number }

/** 1 行ぶんのバー。lanes は使っている段の数。 */
export type TaskBars = { bars: PlacedBar[]; lanes: number }

export type BarIndex = {
    byTask: ReadonlyMap<string, TaskBars>
    byId: ReadonlyMap<string, PlacedBar>
}

/** 期間を日番号で読む。開始と終了が逆なら入れ替える。読めない日付は null。 */
export const readRange = (item: { start: string; end?: string }): DayRange | null => {
    const start = parseDay(item.start)
    const end = parseDay(item.end ?? item.start)
    if (start === null || end === null) return null
    return { start: Math.min(start, end), end: Math.max(start, end) }
}

/** バーの期間。印（milestone）は開始日の 1 日だけを占める。 */
export const barRange = (bar: Pick<GanttBar, "start" | "end" | "milestone">): DayRange | null =>
    readRange(bar.milestone ? { start: bar.start } : bar)

/** 重なるバーを、空いているいちばん上の段に入れる。戻り値は段の数。 */
const assignLanes = (bars: PlacedBar[]): number => {
    bars.sort((a, b) => a.start - b.start || b.end - a.end)
    const laneEnds: number[] = []
    for (const placed of bars) {
        const free = laneEnds.findIndex((end) => end < placed.start)
        placed.lane = free < 0 ? laneEnds.length : free
        laneEnds[placed.lane] = placed.end
    }
    return laneEnds.length
}

/** 日付の読めないバーと、同じ id で後にあるバーは描けないので、ここで外す。 */
export const indexBars = (bars: GanttBar[]): BarIndex => {
    const byTask = new Map<string, TaskBars>()
    const byId = new Map<string, PlacedBar>()
    for (const bar of bars) {
        const range = barRange(bar)
        if (!range || byId.has(bar.id)) continue
        const placed: PlacedBar = { bar, ...range, lane: 0 }
        byId.set(bar.id, placed)
        const group = byTask.get(bar.taskId)
        if (group) group.bars.push(placed)
        else byTask.set(bar.taskId, { bars: [placed], lanes: 1 })
    }
    for (const group of byTask.values()) group.lanes = assignLanes(group.bars)
    return { byTask, byId }
}

/** own が false なら、子孫のバーから求めた期間。 */
export type TaskRange = DayRange & { own: boolean }

const join = (a: DayRange | undefined, b: DayRange | undefined): DayRange | undefined =>
    a && b ? { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) } : (a ?? b)

/** 行ごとの期間。自分のバーがあればその範囲、無ければ子孫のバーの範囲。 */
export const taskRanges = (tree: TaskTree, index: BarIndex): Map<string, TaskRange> => {
    const result = new Map<string, TaskRange>()
    const below = new Map<string, DayRange>()
    // 後ろから見れば、親より先に子がそろう。
    for (const { task, parentId } of tree.nodes.toReversed()) {
        let own: DayRange | undefined
        for (const placed of index.byTask.get(task.id)?.bars ?? []) own = join(own, placed)
        const children = below.get(task.id)
        const range = own ?? children
        if (!range) continue
        result.set(task.id, { start: range.start, end: range.end, own: own !== undefined })
        const total = join(own, children) as DayRange
        if (parentId) below.set(parentId, join(below.get(parentId), total) as DayRange)
    }
    return result
}

/** 同じ行に、期間の重なるバーがあるか。 */
export const hasOverlap = (
    index: BarIndex,
    taskId: string,
    range: DayRange,
    exceptId?: string,
): boolean =>
    (index.byTask.get(taskId)?.bars ?? []).some(
        (other) =>
            other.bar.id !== exceptId && other.start <= range.end && other.end >= range.start,
    )
