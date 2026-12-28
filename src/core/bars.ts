import type { GanttBar } from "../types"
import { parseDay } from "./dates"
import type { DayRange, Timeline } from "./timeline"
import type { TaskTree } from "./tree"

/** 日番号と段（同じ行で重なるときの位置）を付けたバー。 */
export type PlacedBar = DayRange & { bar: GanttBar; lane: number; lanes: number }

export type BarIndex = {
    byTask: Map<string, PlacedBar[]>
    byId: Map<string, PlacedBar>
}

/** 重なるバーを段に分ける。重ならないバーは行の高さをそのまま使う。 */
const assignLanes = (bars: PlacedBar[]): void => {
    bars.sort((a, b) => a.start - b.start || b.end - a.end)
    let cluster: PlacedBar[] = []
    let clusterEnd = -Infinity
    let laneEnds: number[] = []
    const close = () => {
        for (const bar of cluster) bar.lanes = laneEnds.length
    }
    for (const bar of bars) {
        if (bar.start > clusterEnd) {
            close()
            cluster = []
            laneEnds = []
        }
        let lane = laneEnds.findIndex((end) => end < bar.start)
        if (lane < 0) lane = laneEnds.length
        laneEnds[lane] = bar.end
        bar.lane = lane
        cluster.push(bar)
        clusterEnd = Math.max(clusterEnd, bar.end)
    }
    close()
}

/** 期間を日番号で読む。開始と終了が逆なら入れ替える。読めない日付は null。 */
export const readRange = (item: { start: string; end: string }): DayRange | null => {
    const start = parseDay(item.start)
    const end = parseDay(item.end)
    if (start === null || end === null) return null
    return { start: Math.min(start, end), end: Math.max(start, end) }
}

/** バーの期間。印（milestone）は開始日の 1 日だけを占める。 */
export const barRange = (bar: Pick<GanttBar, "start" | "end" | "milestone">): DayRange | null =>
    readRange(bar.milestone ? { start: bar.start, end: bar.start } : bar)

/** 日付が読めないバーは描けないので、ここで外れる。 */
export const indexBars = (bars: GanttBar[]): BarIndex => {
    const byTask = new Map<string, PlacedBar[]>()
    const byId = new Map<string, PlacedBar>()
    for (const bar of bars) {
        const range = barRange(bar)
        if (!range) continue
        const placed: PlacedBar = { bar, ...range, lane: 0, lanes: 1 }
        byId.set(bar.id, placed)
        const list = byTask.get(bar.taskId)
        if (list) list.push(placed)
        else byTask.set(bar.taskId, [placed])
    }
    byTask.forEach(assignLanes)
    return { byTask, byId }
}

export type TaskRange = DayRange & {
    /** 自分のバーの範囲か（false なら子孫のバーの範囲）。 */
    own: boolean
}

const merge = (a: DayRange | undefined, b: DayRange): DayRange => ({
    start: a ? Math.min(a.start, b.start) : b.start,
    end: a ? Math.max(a.end, b.end) : b.end,
})

/** 行ごとの期間。自分のバーがあればその範囲、無ければ子孫のバーの範囲。 */
export const taskRanges = (tree: TaskTree, index: BarIndex): Map<string, TaskRange> => {
    const result = new Map<string, TaskRange>()
    const below = new Map<string, DayRange>()
    // 後ろから見ると、親より先に子がそろう。
    for (let i = tree.nodes.length - 1; i >= 0; i--) {
        const node = tree.nodes[i]
        if (!node) continue
        const id = node.task.id
        let own: DayRange | undefined
        for (const bar of index.byTask.get(id) ?? []) own = merge(own, bar)
        const children = below.get(id)
        const range = own ?? children
        if (!range) continue
        result.set(id, { ...range, own: own !== undefined })
        if (node.parentId) {
            const total = own && children ? merge(children, own) : range
            below.set(node.parentId, merge(below.get(node.parentId), total))
        }
    }
    return result
}

/** 同じ行に、期間が重なるバーがあるか。 */
export const hasOverlap = (
    index: BarIndex,
    taskId: string,
    range: DayRange,
    exceptId?: string,
): boolean =>
    (index.byTask.get(taskId) ?? []).some(
        (p) => p.bar.id !== exceptId && p.start <= range.end && p.end >= range.start,
    )

// ---------------------------------------------------------------------------
// 画面上の位置
// ---------------------------------------------------------------------------

export type Rect = { x: number; y: number; width: number; height: number }

export type RowSize = { rowHeight: number; barHeight: number }

const laneRect = (
    rowIndex: number,
    { lane, lanes }: { lane: number; lanes: number },
    { rowHeight, barHeight }: RowSize,
): { y: number; height: number } => {
    const top = rowIndex * rowHeight
    if (lanes <= 1) return { y: top + (rowHeight - barHeight) / 2, height: barHeight }
    const laneHeight = (rowHeight - 4) / lanes
    const height = Math.max(3, Math.min(barHeight, laneHeight - 1))
    return { y: top + 2 + lane * laneHeight + (laneHeight - height) / 2, height }
}

const MIN_BAR_WIDTH = 5

export type BarRect = Rect & {
    /** 期間の外へ続いているか。 */
    clippedStart: boolean
    clippedEnd: boolean
}

/** 期間を画面上の位置にする。表示期間とまったく重ならなければ null。 */
export const rangeRect = (
    timeline: Timeline,
    range: DayRange,
    rowIndex: number,
    size: RowSize,
    placement: { lane: number; lanes: number } = { lane: 0, lanes: 1 },
    milestone = false,
): BarRect | null => {
    if (range.end < timeline.start || range.start > timeline.end) return null
    const { y, height } = laneRect(rowIndex, placement, size)
    if (milestone) {
        const x = timeline.dayToX(range.start + 0.5) - height / 2
        return { x, y, width: height, height, clippedStart: false, clippedEnd: false }
    }
    const x = timeline.dayToX(Math.max(range.start, timeline.start))
    const right = timeline.dayToX(Math.min(range.end, timeline.end) + 1)
    return {
        x,
        y,
        width: Math.max(MIN_BAR_WIDTH, right - x),
        height,
        clippedStart: range.start < timeline.start,
        clippedEnd: range.end > timeline.end,
    }
}
