import { useLayoutEffect, useRef, type RefObject } from "react"
import type { Reveal } from "../engine/state"
import type { GanttView } from "../engine/view"
import { parseDay } from "../model/dates"
import { barRect } from "../model/layout"
import type { Timeline } from "../model/timeline"

type Memory = {
    timeline: Timeline
    left: number
    /** 前に中央へ置いた日と、そのとき実際に止まった位置。 */
    centered: { day: number; left: number } | null
}

/**
 * スクロール位置の管理。
 * - 最初は initialDate（無ければ今日。期間の外なら最初のデータの日）を左端の近くに出す
 * - 目盛りや期間が変わっても、見ていた日を画面の中央に保つ
 * - 頼まれたもの（reveal）を見える位置に出す
 *
 * 戻り値は、枠の onScroll に渡す関数。
 */
export const useScrollPosition = (
    view: GanttView,
    scrollerRef: RefObject<HTMLDivElement | null>,
    headRef: RefObject<HTMLDivElement | null>,
    tableWidth: number,
): (() => void) => {
    const { timeline, layout, bars, state, options, today, firstDay } = view
    const { reveal } = state
    const memory = useRef<Memory | null>(null)
    const done = useRef<Reveal | null>(null)

    const showDate = (el: HTMLElement, day: number) => {
        el.scrollLeft = timeline.xOf(day) - timeline.columnWidth * 2
    }

    useLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el || memory.current?.timeline === timeline) return
        const before = memory.current
        let centered: Memory["centered"] = null
        if (before) {
            const half = (el.clientWidth - tableWidth) / 2
            // 全体が収まる目盛りでは、その日を中央に置けない。
            // 利用者が動かしていなければ元の日を覚えておき、目盛りを戻したときに戻れるようにする。
            const day =
                before.centered?.left === before.left
                    ? before.centered.day
                    : before.timeline.dayAt(before.left + half)
            el.scrollLeft = timeline.xOf(day) - half
            centered = { day, left: el.scrollLeft }
        } else {
            const initial = parseDay(options.initialDate) ?? today
            if (initial >= timeline.start && initial <= timeline.end) showDate(el, initial)
            else if (firstDay !== null) showDate(el, firstDay)
        }
        memory.current = { timeline, left: el.scrollLeft, centered }
    })

    useLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el || !reveal || done.current === reveal) return
        if (reveal.type === "date") {
            done.current = reveal
            showDate(el, reveal.day)
            return
        }
        const placed = reveal.type === "bar" ? bars.byId.get(reveal.id) : undefined
        const row = layout.find(placed ? placed.bar.taskId : reveal.id)
        // 足したばかりの行やバーは、ホストがデータを戻すまで現れない。現れたときに出す。
        if (!row || (reveal.type === "bar" && !placed)) return
        done.current = reveal

        const visible = el.clientHeight - (headRef.current?.offsetHeight ?? 0)
        const bottom = row.top + row.height
        if (row.top < el.scrollTop) el.scrollTop = row.top
        else if (bottom > el.scrollTop + visible) el.scrollTop = bottom - visible

        const rect = placed && barRect(timeline, layout, placed)
        if (!rect) return
        const width = el.clientWidth - tableWidth
        if (rect.x < el.scrollLeft || rect.x + rect.width > el.scrollLeft + width) {
            el.scrollLeft = rect.x - Math.max(24, (width - rect.width) / 3)
        }
    })

    // 期間が縮むと、ブラウザが先に scrollLeft を詰めてしまう。直前の値を自分で覚えておく。
    return () => {
        if (memory.current && scrollerRef.current) {
            memory.current.left = scrollerRef.current.scrollLeft
        }
    }
}
