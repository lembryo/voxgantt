import { useState, type RefObject } from "react"
import { useIsomorphicLayoutEffect } from "./useControlled"

/** 描く必要のある範囲（スクロールする中身の座標）。 */
export type Viewport = {
    left: number
    right: number
    top: number
    bottom: number
    /** スクロール枠の幅。 */
    width: number
}

const STEP = 120
const MARGIN = 240

/** 大きさを測れないとき（サーバー側の描画やテスト）に仮定する大きさ。 */
const FALLBACK = { width: 1200, height: 800 }

const measure = (el: HTMLElement | null): Viewport => {
    const width = el?.clientWidth || FALLBACK.width
    const height = el?.clientHeight || FALLBACK.height
    // STEP ごとに丸め、少しのスクロールでは描き直さない。
    const floor = (n: number) => Math.floor(n / STEP) * STEP
    const left = floor(el?.scrollLeft ?? 0)
    const top = floor(el?.scrollTop ?? 0)
    return {
        left: left - MARGIN,
        right: left + width + STEP + MARGIN,
        top: top - MARGIN,
        bottom: top + height + STEP + MARGIN,
        width,
    }
}

const same = (a: Viewport, b: Viewport) =>
    a.left === b.left &&
    a.right === b.right &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.width === b.width

export const useViewport = (ref: RefObject<HTMLElement | null>): Viewport => {
    const [viewport, setViewport] = useState(() => measure(null))
    useIsomorphicLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        const update = () => {
            const next = measure(el)
            setViewport((current) => (same(current, next) ? current : next))
        }
        update()
        el.addEventListener("scroll", update, { passive: true })
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update)
        observer?.observe(el)
        return () => {
            el.removeEventListener("scroll", update)
            observer?.disconnect()
        }
    }, [ref])
    return viewport
}
