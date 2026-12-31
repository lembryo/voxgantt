import type { PointerEvent as ReactPointerEvent } from "react"

/** これより動いたらドラッグとみなす(px)。 */
const THRESHOLD = 4
/** 枠の端からこの距離に入ると、自動でスクロールする(px)。 */
const EDGE = 36
const MAX_SPEED = 16

export type TrackOptions = {
    /** 端に近づいたときに動かすスクロール枠と、固定表示に隠れている左・上の幅。 */
    scroller?: HTMLElement | null
    inset?: { left: number; top: number }
    axis?: "both" | "y"
    /** しきい値を超えて動いた後の、動くたび（自動スクロール中は毎フレーム）。 */
    onMove: (clientX: number, clientY: number) => void
    /** moved が false ならクリック。cancelled は Esc や中断。 */
    onEnd: (result: { moved: boolean; cancelled: boolean }) => void
}

/** 端の近くでつかんだだけでは動かさない。つかんだ位置から端へ向かったときだけ動かす。 */
const speed = (position: number, from: number, min: number, max: number): number => {
    if (max - min < EDGE * 3) return 0
    if (position < min + EDGE && position < from)
        return -Math.min(1, (min + EDGE - position) / EDGE) * MAX_SPEED
    if (position > max - EDGE && position > from)
        return Math.min(1, (position - max + EDGE) / EDGE) * MAX_SPEED
    return 0
}

/** pointerdown から離すまでを追う。後始末もここで行う。 */
export const trackPointer = (start: ReactPointerEvent, options: TrackOptions): void => {
    const { scroller, inset = { left: 0, top: 0 }, axis = "both" } = options
    const { pointerId } = start
    let x = start.clientX
    let y = start.clientY
    let moved = false
    let frame = 0

    const autoScroll = () => {
        frame = requestAnimationFrame(autoScroll)
        if (!scroller) return
        const box = scroller.getBoundingClientRect()
        const dx =
            axis === "both"
                ? speed(x, start.clientX, box.left + inset.left, box.left + scroller.clientWidth)
                : 0
        const dy = speed(y, start.clientY, box.top + inset.top, box.top + scroller.clientHeight)
        if (dx === 0 && dy === 0) return
        const { scrollLeft, scrollTop } = scroller
        scroller.scrollLeft += dx
        scroller.scrollTop += dy
        if (scroller.scrollLeft !== scrollLeft || scroller.scrollTop !== scrollTop) {
            options.onMove(x, y)
        }
    }

    const finish = (cancelled: boolean) => {
        cancelAnimationFrame(frame)
        window.removeEventListener("scroll", onScroll, true)
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("keydown", onKey, true)
        options.onEnd({ moved, cancelled })
    }
    const onMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return
        x = e.clientX
        y = e.clientY
        if (!moved) {
            if (Math.hypot(x - start.clientX, y - start.clientY) < THRESHOLD) return
            moved = true
            if (typeof requestAnimationFrame === "function")
                frame = requestAnimationFrame(autoScroll)
        }
        options.onMove(x, y)
    }
    // ホイールなどで中身が動くと、同じ位置でも別の場所を指すことになるので、求め直す。
    const onScroll = () => {
        if (moved) options.onMove(x, y)
    }
    const onUp = (e: PointerEvent) => {
        if (e.pointerId === pointerId) finish(false)
    }
    const onCancel = (e: PointerEvent) => {
        if (e.pointerId === pointerId) finish(true)
    }
    const onKey = (e: KeyboardEvent) => {
        if (e.key !== "Escape") return
        e.preventDefault()
        e.stopPropagation()
        finish(true)
    }

    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    window.addEventListener("keydown", onKey, true)
}
