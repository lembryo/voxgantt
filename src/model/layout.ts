import type { BarIndex, PlacedBar } from "./bars"
import type { Side } from "./links"
import type { DayRange, Timeline } from "./timeline"
import type { TaskNode } from "./tree"

export type RowMetrics = { rowHeight: number; barHeight: number }

export type Row = { node: TaskNode; index: number; top: number; height: number; lanes: number }

export type RowLayout = {
    rows: Row[]
    /** 行の id から位置を引く。画面に出ていない行は undefined。 */
    find: (taskId: string) => Row | undefined
    /** y の位置の行。上下にはみ出したら undefined。 */
    at: (y: number) => Row | undefined
    height: number
    barHeight: number
}

export type Rect = { x: number; y: number; width: number; height: number }

/** clippedStart / clippedEnd は、表示する期間の外へ続いているか。 */
export type BarRect = Rect & { clippedStart: boolean; clippedEnd: boolean }

/** 段と段の間。上下の余白も合わせてこの大きさにする。 */
const LANE_GAP = 4
const MIN_BAR_WIDTH = 5

/** 行を上から積む。どの行も、バーがすべて入る高さにする。 */
export const layoutRows = (
    nodes: TaskNode[],
    bars: BarIndex | null,
    { rowHeight, barHeight }: RowMetrics,
): RowLayout => {
    const byId = new Map<string, Row>()
    let top = 0
    const rows = nodes.map((node, index): Row => {
        const lanes = bars?.byTask.get(node.task.id)?.lanes ?? 1
        const needed = lanes > 1 ? lanes * (barHeight + LANE_GAP) + LANE_GAP : barHeight
        const row = { node, index, top, height: Math.max(rowHeight, needed), lanes }
        byId.set(node.task.id, row)
        top += row.height
        return row
    })
    const at = (y: number): Row | undefined => {
        if (y < 0 || y >= top) return undefined
        let low = 0
        let high = rows.length - 1
        while (low < high) {
            const middle = (low + high + 1) >> 1
            if ((rows[middle] as Row).top <= y) low = middle
            else high = middle - 1
        }
        return rows[low]
    }
    return { rows, find: (id) => byId.get(id), at, height: top, barHeight }
}

/** 期間を画面上の位置にする。表示する期間とまったく重ならなければ null。 */
export const rangeRect = (
    timeline: Timeline,
    layout: RowLayout,
    row: Row,
    range: DayRange,
    lane = 0,
    milestone = false,
): BarRect | null => {
    if (range.end < timeline.start || range.start > timeline.end) return null
    const height = layout.barHeight
    // 段の数が変わっても、積んだ全体が行の中央に来るようにする。
    const lanes = Math.max(row.lanes, 1)
    const stack = lanes * (height + LANE_GAP) - LANE_GAP
    const y = row.top + (row.height - stack) / 2 + Math.min(lane, lanes - 1) * (height + LANE_GAP)
    if (milestone) {
        const x = timeline.xOf(range.start + 0.5) - height / 2
        return { x, y, width: height, height, clippedStart: false, clippedEnd: false }
    }
    const x = timeline.xOf(Math.max(range.start, timeline.start))
    const right = timeline.xOf(Math.min(range.end, timeline.end) + 1)
    return {
        x,
        y,
        width: Math.max(MIN_BAR_WIDTH, right - x),
        height,
        clippedStart: range.start < timeline.start,
        clippedEnd: range.end > timeline.end,
    }
}

/** 矢印を引き出す点の大きさ(px)。バーの外側に付く。 */
const DOT_SIZE = 16

/**
 * 同じ段の隣のバーが近く、矢印を引き出す点が重なる端。
 * placed は開始日の順。結果はバーの id から引く。
 */
export const crowdedSides = (
    items: { placed: PlacedBar; rect: Rect | null }[],
): Map<string, Side[]> => {
    const crowded = new Map<string, Side[]>()
    const add = (id: string, side: Side) => crowded.set(id, [...(crowded.get(id) ?? []), side])
    const last = new Map<number, { id: string; right: number }>()
    for (const { placed, rect } of items) {
        if (!rect) continue
        const { id } = placed.bar
        const before = last.get(placed.lane)
        if (before && rect.x - before.right < DOT_SIZE) {
            add(before.id, "end")
            add(id, "start")
        }
        last.set(placed.lane, { id, right: rect.x + rect.width })
    }
    return crowded
}

/** 置いてあるバーの位置。行が画面に出ていなければ null。 */
export const barRect = (
    timeline: Timeline,
    layout: RowLayout,
    placed: PlacedBar,
): BarRect | null => {
    const row = layout.find(placed.bar.taskId)
    return row ? rangeRect(timeline, layout, row, placed, placed.lane, placed.bar.milestone) : null
}
