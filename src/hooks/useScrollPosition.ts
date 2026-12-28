import { useRef, type RefObject } from "react"
import { parseDay } from "../core/dates"
import type { Timeline } from "../core/timeline"
import type { GanttState } from "../state/types"
import { useIsomorphicLayoutEffect } from "./useControlled"

type Position = {
    timeline: Timeline
    left: number
    /** 前に中央へ置こうとした日と、そのとき実際に止まった位置。 */
    settled?: { day: number; left: number }
}

/**
 * スクロール位置の管理。
 * - 最初は initialDate（無ければ今日）を左端の近くに出す
 * - 目盛りや期間が変わっても、見ていた日を画面の中央に保つ
 * - 頼まれた行・バー・日付（reveal）を見える位置に出す
 *
 * 戻り値は、枠の onScroll に渡す関数。
 */
export const useScrollPosition = (
    gantt: GanttState,
    scrollerRef: RefObject<HTMLDivElement | null>,
    headerRef: RefObject<HTMLDivElement | null>,
    tableWidth: number,
): (() => void) => {
    const { timeline, reveal, size, props, today, rowIndex, bars } = gantt
    const last = useRef<Position | null>(null)

    const showDate = (el: HTMLElement, day: number) => {
        el.scrollLeft = timeline.dayToX(day) - timeline.columnWidth * 2
    }

    useIsomorphicLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el) return
        const before = last.current
        let day: number | undefined
        if (!before) {
            const initial = parseDay(props.initialDate) ?? today
            if (initial >= timeline.start && initial <= timeline.end) showDate(el, initial)
        } else {
            const half = (el.clientWidth - tableWidth) / 2
            // 全体が画面に収まる目盛りでは中央に置けない。動かされていなければ、元の日を使い続ける。
            const { settled } = before
            day =
                settled?.left === before.left
                    ? settled.day
                    : before.timeline.xToDay(before.left + half)
            el.scrollLeft = timeline.dayToX(day) - half
        }
        const left = el.scrollLeft
        last.current = { timeline, left, settled: day === undefined ? undefined : { day, left } }
    }, [timeline])

    useIsomorphicLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el || !reveal) return
        const showRow = (taskId: string) => {
            const row = rowIndex.get(taskId)
            if (row === undefined) return
            const visible = el.clientHeight - (headerRef.current?.offsetHeight ?? 0)
            const top = row * size.rowHeight
            const bottom = top + size.rowHeight
            if (top < el.scrollTop) el.scrollTop = top
            else if (bottom > el.scrollTop + visible) el.scrollTop = bottom - visible
        }
        if (reveal.kind === "date") {
            showDate(el, reveal.day)
        } else if (reveal.kind === "task") {
            showRow(reveal.id)
        } else {
            const placed = bars.byId.get(reveal.id)
            if (!placed) return
            showRow(placed.bar.taskId)
            const visible = el.clientWidth - tableWidth
            const left = timeline.dayToX(placed.start)
            const right = timeline.dayToX(placed.end + 1)
            if (left < el.scrollLeft || right > el.scrollLeft + visible) {
                el.scrollLeft = left - Math.max(24, (visible - (right - left)) / 3)
            }
        }
    }, [reveal])

    // 期間が縮むと、ブラウザが先に scrollLeft を詰めてしまう。直前の値を自分で覚えておく。
    return () => {
        if (last.current && scrollerRef.current) last.current.left = scrollerRef.current.scrollLeft
    }
}
