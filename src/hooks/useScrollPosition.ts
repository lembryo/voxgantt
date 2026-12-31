import { useLayoutEffect, useRef, type RefObject } from "react"
import type { Reveal } from "../engine/state"
import type { GanttView } from "../engine/view"
import { parseDay } from "../model/dates"
import { barRect } from "../model/layout"
import type { Timeline } from "../model/timeline"

type Memory = {
    timeline: Timeline
    left: number
    /** 日程の見えている幅の半分。 */
    half: number
    /** 枠が非表示で、位置を決められなかった。 */
    hidden: boolean
    /** 前に中央へ置いた日と、そのとき実際に止まった位置。 */
    centered: { day: number; left: number } | null
}

/**
 * スクロール位置の管理。
 * - 最初は initialDate（無ければ今日。期間の外なら最初のデータの日）を左端の近くに出す
 * - 非表示のタブの中などで作られたら、見えたときに位置を決める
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
    const done = useRef<{ reveal: Reveal; hidden: boolean } | null>(null)

    const showDate = (el: HTMLElement, day: number) => {
        el.scrollLeft = timeline.xOf(day) - timeline.columnWidth * 2
    }

    useLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el) return
        const before = memory.current
        const hidden = el.clientWidth === 0
        const appeared = before !== null && before.hidden && !hidden
        if (before?.timeline === timeline && !appeared) return
        const half = (el.clientWidth - tableWidth) / 2
        // 全体が収まる目盛りでは、その日を中央に置けない。
        // 利用者が動かしていなければ元の日を覚えておき、目盛りを戻したときに戻れるようにする。
        const kept =
            before?.centered && (before.hidden || before.centered.left === before.left)
                ? before.centered.day
                : null
        /** 中央に保つ日。まだ一度も見えていなければ null。 */
        const day =
            before && !before.hidden
                ? (kept ?? before.timeline.dayAt(before.left + (hidden ? before.half : half)))
                : kept
        let centered: Memory["centered"] = null
        if (before && hidden) {
            centered = day === null ? null : { day, left: 0 }
        } else if (day !== null) {
            el.scrollLeft = timeline.xOf(day) - half
            centered = { day, left: el.scrollLeft }
        } else {
            const initial = parseDay(options.initialDate) ?? today
            if (initial >= timeline.start && initial <= timeline.end) showDate(el, initial)
            else if (firstDay !== null) showDate(el, firstDay)
        }
        memory.current = { timeline, left: el.scrollLeft, half, hidden, centered }
    })

    useLayoutEffect(() => {
        const el = scrollerRef.current
        if (!el || !reveal) return
        const hidden = el.clientWidth === 0
        // 非表示の間に動かしても効かないので、見えたときにもう一度動かす。
        if (done.current?.reveal === reveal && (hidden || !done.current.hidden)) return
        const width = el.clientWidth - tableWidth
        if (reveal.type === "date") {
            done.current = { reveal, hidden }
            const x = timeline.xOf(reveal.day)
            const seen = x >= el.scrollLeft && x + timeline.columnWidth <= el.scrollLeft + width
            if (!reveal.ifHidden || !seen) showDate(el, reveal.day)
            return
        }
        const placed = reveal.type === "bar" ? bars.byId.get(reveal.id) : undefined
        const row = layout.find(placed ? placed.bar.taskId : reveal.id)
        // 足したばかりの行やバーは、ホストがデータを戻すまで現れない。現れたときに出す。
        if (!row || (reveal.type === "bar" && !placed)) return
        done.current = { reveal, hidden }

        const visible = el.clientHeight - (headRef.current?.offsetHeight ?? 0)
        const bottom = row.top + row.height
        if (row.top < el.scrollTop) el.scrollTop = row.top
        else if (bottom > el.scrollTop + visible) el.scrollTop = bottom - visible

        const rect = placed && barRect(timeline, layout, placed)
        if (!rect) return
        if (rect.x < el.scrollLeft || rect.x + rect.width > el.scrollLeft + width) {
            el.scrollLeft = rect.x - Math.max(24, (width - rect.width) / 3)
        }
    })

    // 期間が縮むと、ブラウザが先に scrollLeft を詰めてしまう。直前の値を自分で覚えておく。
    return () => {
        const el = scrollerRef.current
        if (memory.current && el) memory.current.left = el.scrollLeft
    }
}
