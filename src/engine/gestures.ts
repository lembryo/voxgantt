import type { PlacedBar } from "../model/bars"
import { barRect, type Row } from "../model/layout"
import { defaultSide, pickLinkType, type Side } from "../model/links"
import { moveRange, resizeRange, type DayRange } from "../model/timeline"
import type { GanttLinkType, GanttTask } from "../types"
import type { GanttActions } from "./actions"
import { taskOf, type GanttView } from "./view"

/**
 * 日程の上でのドラッグ。
 *
 * つかんだ場所から begin でドラッグの種類を決め、動くたびに preview で
 * 「いま離したらどうなるか」を求め、離したら finish で反映する。
 * 座標はすべて、日程の左上を原点とする px。
 */

export type Point = { x: number; y: number }

/** つかんだもの。 */
export type Grip = {
    barId?: string
    /** 伸縮のつかみ。 */
    edge?: Side
    /** 矢印を引き出す点。 */
    dot?: Side
    /** Ctrl（Mac は ⌘）を押しているか。 */
    copyKey: boolean
}

export type Gesture =
    | { type: "move"; source: PlacedBar; row: Row; copy: boolean }
    | { type: "resize"; source: PlacedBar; row: Row; side: Side }
    | { type: "create"; task: GanttTask; row: Row }
    | { type: "link"; source: PlacedBar; side: Side }

export type GesturePreview =
    | {
          type: "place"
          /** もとのバー。新しく作るときは null。 */
          source: PlacedBar | null
          copy: boolean
          range: DayRange
          row: Row
          blocked: boolean
      }
    | {
          type: "link"
          source: PlacedBar
          side: Side
          point: Point
          target: PlacedBar | null
          linkType: GanttLinkType | null
          blocked: boolean
      }

/** バーの左右にはみ出しても、当たったとみなす幅。矢印を引き出す点の分。 */
const BAR_MARGIN = 10

/** その位置にあるバー。 */
const barAt = (view: GanttView, { x, y }: Point): PlacedBar | undefined => {
    const row = view.layout.at(y)
    const group = row && view.bars.byTask.get(row.node.task.id)
    return group?.bars.find((placed) => {
        const rect = barRect(view.timeline, view.layout, placed)
        if (!rect || x < rect.x - BAR_MARGIN || x > rect.x + rect.width + BAR_MARGIN) return false
        // 段が 1 つの行では、行のどの高さでもよい。
        return group.lanes === 1 || (y >= rect.y - 2 && y <= rect.y + rect.height + 2)
    })
}

/** ドラッグの種類を決める。始められないときは null（クリックだけを受け付ける）。 */
export const beginGesture = (view: GanttView, grip: Grip, origin: Point): Gesture | null => {
    const { mode, can, layout, bars } = view
    const source = grip.barId === undefined ? undefined : bars.byId.get(grip.barId)
    if (!source) {
        const row = layout.at(origin.y)
        if (!row || mode !== "select" || !view.showBars) return null
        const { task } = row.node
        return can("barCreate", { task }) ? { type: "create", task, row } : null
    }
    const { bar } = source
    const target = { bar, task: taskOf(view, bar.taskId) }
    const row = layout.find(bar.taskId)
    if (!row) return null
    if (mode === "link" || grip.dot) {
        if (mode === "copy" || !can("linkCreate", target)) return null
        return { type: "link", source, side: grip.dot ?? defaultSide(view.linkTypes) }
    }
    if (mode === "copy" || grip.copyKey) {
        return can("barCopy", target) ? { type: "move", source, row, copy: true } : null
    }
    if (grip.edge && !bar.milestone && can("barResize", target)) {
        return { type: "resize", source, row, side: grip.edge }
    }
    return can("barMove", target) ? { type: "move", source, row, copy: false } : null
}

/** ドラッグを始められなかった理由を伝える。操作の種類ごとに止めているときは、何も言わない。 */
export const explainRefusal = (
    view: GanttView,
    actions: GanttActions,
    grip: Grip,
    origin: Point,
): void => {
    if (view.mode !== "select") return
    if (grip.barId !== undefined) {
        const bar = view.bars.byId.get(grip.barId)?.bar
        if (!grip.dot && !grip.copyKey) actions.explainLock(taskOf(view, bar?.taskId), bar)
        return
    }
    const task = view.layout.at(origin.y)?.node.task
    if (!task) return
    if (!view.can("barCreate", { task })) actions.explainLock(task)
    else if (!view.showBars) actions.notify(view.labels.barsHidden)
}

/** 端から出ても、いちばん近い行を指す。 */
const rowNear = (view: GanttView, y: number): Row | undefined => {
    const { layout } = view
    return layout.at(Math.min(layout.height - 1, Math.max(0, y)))
}

export const previewGesture = (
    view: GanttView,
    actions: GanttActions,
    gesture: Gesture,
    origin: Point,
    point: Point,
): GesturePreview => {
    const { timeline, snap } = view
    const dx = point.x - origin.x

    if (gesture.type === "link") {
        const { source, side } = gesture
        const hit = barAt(view, point)
        const target = hit && hit.bar.id !== source.bar.id ? hit : null
        let linkType: GanttLinkType | null = null
        if (target) {
            // 相手のどちら側に落としたかで、始まりと終わりを選ぶ。
            const center = (timeline.xOf(target.start) + timeline.xOf(target.end + 1)) / 2
            const to = view.mode !== "link" && point.x > center ? "end" : "start"
            linkType = pickLinkType(view.linkTypes, side, to)
        }
        const blocked =
            target !== null &&
            (linkType === null || actions.linkError(source.bar.id, target.bar.id) !== null)
        return { type: "link", source, side, point, target, linkType, blocked }
    }

    if (gesture.type === "create") {
        const { task, row } = gesture
        const a = timeline.columnAt(origin.x)
        const b = timeline.columnAt(point.x)
        const range = { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) }
        const blocked = actions.overlapError(task.id, range) !== null
        return { type: "place", source: null, copy: false, range, row, blocked }
    }

    const { source } = gesture
    if (gesture.type === "resize") {
        const { row, side } = gesture
        const range = resizeRange(timeline, source, side, dx, snap)
        const blocked = actions.overlapError(source.bar.taskId, range, source.bar.id) !== null
        return { type: "place", source, copy: false, range, row, blocked }
    }

    const { copy } = gesture
    const range = moveRange(timeline, source, dx, snap)
    const own = { bar: source.bar, task: taskOf(view, source.bar.taskId) }
    const free = copy || view.can("barMoveRow", own)
    const row = (free && rowNear(view, point.y)) || gesture.row
    const { id, readOnly } = row.node.task
    const blocked =
        (copy ? !actions.canPaste(id, source.bar) : Boolean(readOnly)) ||
        actions.overlapError(id, range, copy ? undefined : source.bar.id) !== null
    return { type: "place", source, copy, range, row, blocked }
}

/** ドラッグの結果を反映する。置けないときは actions が理由を伝える。 */
export const finishGesture = (preview: GesturePreview, actions: GanttActions): void => {
    if (preview.type === "link") {
        const { source, target, linkType } = preview
        if (target) actions.connect(source.bar.id, target.bar.id, linkType)
        return
    }
    const { source, copy, range, row } = preview
    const { id } = row.node.task
    if (!source) actions.createBar(id, range)
    else if (copy) actions.pasteBar(source.bar, id, range.start)
    else actions.placeBar(source.bar.id, range, id)
}
