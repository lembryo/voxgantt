import { useLayoutEffect, useState, type RefObject } from "react"
import type { Row, RowLayout } from "../model/layout"
import type { Column, Timeline } from "../model/timeline"

/** 描く必要のある範囲（スクロールする中身の座標）。 */
export type Viewport = {
    left: number
    right: number
    top: number
    bottom: number
    /** スクロール枠の幅。 */
    width: number
    /** 枠が非表示か。見えたときに描き直すために持つ。 */
    hidden: boolean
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
        hidden: el?.clientWidth === 0,
    }
}

const same = (a: Viewport, b: Viewport) =>
    a.left === b.left &&
    a.right === b.right &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.width === b.width &&
    a.hidden === b.hidden

export const useViewport = (ref: RefObject<HTMLElement | null>): Viewport => {
    const [viewport, setViewport] = useState(() => measure(null))
    useLayoutEffect(() => {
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

/** 描く必要のある行。keepId の行は、画面の外でも残す。 */
export const visibleRows = (layout: RowLayout, viewport: Viewport, keepId?: string): Row[] => {
    const from = layout.at(Math.max(0, viewport.top))?.index ?? 0
    const to = layout.at(viewport.bottom)?.index ?? layout.rows.length - 1
    const rows = layout.rows.slice(from, to + 1)
    const kept = keepId === undefined ? undefined : layout.find(keepId)
    // 上から順の並びを崩さない。並びが変わると、入力欄が動いてフォーカスを失う。
    if (kept && kept.index < from) return [kept, ...rows]
    return kept && kept.index > to ? [...rows, kept] : rows
}

/** 描く必要のある列。 */
export const visibleColumns = (timeline: Timeline, viewport: Viewport): Column[] =>
    timeline.columns.slice(
        Math.max(0, Math.floor(viewport.left / timeline.columnWidth)),
        Math.max(0, Math.ceil(viewport.right / timeline.columnWidth)),
    )
