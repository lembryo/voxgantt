import { useState, type PointerEvent, type RefObject } from "react"
import { rangeRect, type PlacedBar } from "../core/bars"
import { pickLinkType, type LinkSide } from "../core/links"
import { moveRange, resizeRange, type DayRange } from "../core/timeline"
import type { Gantt } from "../state/useGantt"
import type { GanttLinkType, GanttTask } from "../types"
import { trackPointer } from "./trackPointer"

/** ドラッグ中に見せる、離したときの結果。 */
export type TimelineDrag =
    | {
          kind: "place"
          /** もとのバー。新しく作るときは null。 */
          source: PlacedBar | null
          copy: boolean
          range: DayRange
          row: number
          blocked: boolean
      }
    | {
          kind: "link"
          source: PlacedBar
          side: LinkSide
          x: number
          y: number
          target: PlacedBar | null
          type: GanttLinkType | null
          blocked: boolean
      }

type Preview = (x: number, y: number) => TimelineDrag

type Options = {
    scrollerRef: RefObject<HTMLDivElement | null>
    headerRef: RefObject<HTMLDivElement | null>
    tableWidth: number
}

/** その位置にあるバー。押しやすいよう左右に少し余裕を持たせる。 */
const barAt = (gantt: Gantt, x: number, y: number): PlacedBar | undefined => {
    const { size, rows, bars, timeline } = gantt
    const row = Math.floor(y / size.rowHeight)
    const taskId = rows[row]?.task.id
    if (taskId === undefined) return undefined
    return bars.byTask.get(taskId)?.find((placed) => {
        const rect = rangeRect(timeline, placed, row, size, placed, placed.bar.milestone)
        if (!rect || x < rect.x - 10 || x > rect.x + rect.width + 10) return false
        return placed.lanes === 1 || (y >= rect.y - 1 && y <= rect.y + rect.height + 1)
    })
}

/** 日程の上でのドラッグ（移動・伸縮・コピー・作成・矢印）。 */
export const useTimelineDrag = (gantt: Gantt, options: Options) => {
    const [drag, setDrag] = useState<TimelineDrag | null>(null)
    const { timeline, size, bars, rows, tree, mode, actions, can, props } = gantt
    const snap = props.snap ?? "day"

    const rowAt = (y: number) =>
        Math.min(rows.length - 1, Math.max(0, Math.floor(y / size.rowHeight)))

    const linkPreview =
        (source: PlacedBar, side: LinkSide): Preview =>
        (x, y) => {
            const hit = barAt(gantt, x, y)
            const target = hit && hit.bar.id !== source.bar.id ? hit : null
            let type: GanttLinkType | null = null
            if (target) {
                const middle = timeline.dayToX((target.start + target.end + 1) / 2)
                // 矢印モードでは、いつも相手の始まりへつなぐ。
                const to = mode !== "link" && x > middle ? "end" : "start"
                type = pickLinkType(gantt.linkTypes, side, to)
            }
            const blocked =
                target !== null &&
                (type === null || actions.linkError(source.bar.id, target.bar.id) !== null)
            return { kind: "link", source, side, x, y, target, type, blocked }
        }

    const resizePreview =
        (source: PlacedBar, side: LinkSide, originX: number, row: number): Preview =>
        (x) => {
            const range = resizeRange(timeline, source, side, x - originX, snap)
            const blocked = actions.overlapError(source.bar.taskId, range, source.bar.id) !== null
            return { kind: "place", source, copy: false, range, row, blocked }
        }

    const movePreview =
        (source: PlacedBar, copy: boolean, originX: number, sourceRow: number): Preview =>
        (x, y) => {
            const range = moveRange(timeline, source, x - originX, snap)
            const row = copy || can("barMoveRow") ? rowAt(y) : sourceRow
            const target = rows[row]?.task
            const error =
                target && actions.overlapError(target.id, range, copy ? undefined : source.bar.id)
            const blocked = !target || Boolean(target.readOnly) || Boolean(error)
            return { kind: "place", source, copy, range, row, blocked }
        }

    const createPreview =
        (task: GanttTask, originX: number, row: number): Preview =>
        (x) => {
            const a = timeline.columnAt(originX)
            const b = timeline.columnAt(x)
            const range = { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) }
            const blocked = actions.overlapError(task.id, range) !== null
            return { kind: "place", source: null, copy: false, range, row, blocked }
        }

    const finish = (result: TimelineDrag) => {
        if (result.kind === "link") {
            const { source, target, type } = result
            if (target && type) actions.connect(source.bar.id, target.bar.id, type)
            return
        }
        const { source, copy, range, row } = result
        const task = rows[row]?.task
        if (!task || task.readOnly) return
        if (!source) actions.createBar(task.id, range)
        else if (copy) actions.pasteBar(source.bar, task.id, range.start)
        else actions.placeBar(source.bar.id, range, task.id)
    }

    const start = (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 || !(e.target instanceof Element)) return
        const { target } = e
        const surface = e.currentTarget
        const toLocal = (clientX: number, clientY: number) => {
            const box = surface.getBoundingClientRect()
            return { x: clientX - box.left, y: clientY - box.top }
        }
        const origin = toLocal(e.clientX, e.clientY)
        const read = (name: "bar" | "link" | "edge" | "dot") =>
            target.closest(`[data-vox-${name}]`)?.getAttribute(`data-vox-${name}`) ?? undefined

        const barId = read("bar")
        const linkId = read("link")
        const source = barId === undefined ? undefined : bars.byId.get(barId)
        const row = rowAt(origin.y)
        const task = source ? tree.byId.get(source.bar.taskId)?.task : rows[row]?.task

        // 指では、まず触れて選び、選んだバーだけを動かせる。画面のスクロールを妨げないため。
        const touch = e.pointerType === "touch"
        const { selection } = gantt
        const grabbed = !touch || (selection?.type === "bar" && selection.id === barId)

        const choosePreview = (): Preview | null => {
            if (!task || !grabbed) return null
            if (!source) {
                const free = linkId === undefined && !touch && mode === "select"
                return free && can("barCreate", task) ? createPreview(task, origin.x, row) : null
            }
            const dot = read("dot")
            const edge = read("edge")
            if ((dot || mode === "link") && can("linkCreate")) {
                return linkPreview(source, dot === "start" ? "start" : "end")
            }
            if (mode === "link") return null
            if (edge && mode === "select") {
                const side = edge === "start" ? "start" : "end"
                return resizePreview(source, side, origin.x, row)
            }
            const copy = mode === "copy" || e.ctrlKey || e.metaKey
            return (copy ? can("barCopy") : can("barMove", task, source.bar))
                ? movePreview(source, copy, origin.x, row)
                : null
        }

        const click = () => {
            if (source) {
                actions.select({ type: "bar", id: source.bar.id })
                props.onBarClick?.(source.bar)
                if (mode === "copy") actions.copyBar(source.bar.id)
            } else if (linkId !== undefined) {
                actions.select({ type: "link", id: linkId })
            } else if (task) {
                actions.select({ type: "task", id: task.id })
            }
        }

        const preview = choosePreview()
        let current: TimelineDrag | null = null
        trackPointer(e, {
            scroller: options.scrollerRef.current,
            inset: { left: options.tableWidth, top: options.headerRef.current?.offsetHeight ?? 0 },
            onMove: (clientX, clientY) => {
                if (!preview) return
                if (!current && source) actions.select({ type: "bar", id: source.bar.id })
                const { x, y } = toLocal(clientX, clientY)
                current = preview(x, y)
                setDrag(current)
            },
            onEnd: ({ moved, cancelled }) => {
                setDrag(null)
                if (cancelled) return
                if (!moved) click()
                else if (current) finish(current)
            },
        })
    }

    return { drag, start }
}
