import type { GanttLink, GanttLinkType } from "../types"
import type { Rect } from "./bars"

export type LinkSide = "start" | "end"

export const DEFAULT_LINK_TYPE: GanttLinkType = "finish-to-start"

/** 矢印の両端が、それぞれバーのどちら側に付くか。 */
export const linkSides = (type: GanttLinkType = DEFAULT_LINK_TYPE): [LinkSide, LinkSide] => [
    type.startsWith("finish") ? "end" : "start",
    type.endsWith("start") ? "start" : "end",
]

export const linkTypeOf = (from: LinkSide, to: LinkSide): GanttLinkType =>
    `${from === "end" ? "finish" : "start"}-to-${to === "start" ? "start" : "finish"}`

/**
 * ドラッグの結果から矢印の種類を決める。
 * 望みの種類が許されていなければ、出発側が同じ別の種類を探す。無ければ null。
 */
export const pickLinkType = (
    allowed: GanttLinkType[],
    from: LinkSide,
    to: LinkSide,
): GanttLinkType | null => {
    const wanted = linkTypeOf(from, to)
    if (allowed.includes(wanted)) return wanted
    return allowed.find((type) => linkSides(type)[0] === from) ?? null
}

export const linkExists = (links: GanttLink[], from: string, to: string): boolean =>
    links.some((link) => link.from === from && link.to === to)

/** from → to を足すと、たどって元に戻れてしまうか。 */
export const createsCycle = (links: GanttLink[], from: string, to: string): boolean => {
    const next = new Map<string, string[]>()
    for (const link of links) {
        const list = next.get(link.from)
        if (list) list.push(link.to)
        else next.set(link.from, [link.to])
    }
    const seen = new Set<string>()
    const stack = [to]
    for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
        if (id === from) return true
        if (seen.has(id)) continue
        seen.add(id)
        stack.push(...(next.get(id) ?? []))
    }
    return false
}

export type LinkPath = {
    d: string
    /** 矢じり。 */
    head: string
    middle: { x: number; y: number }
    left: number
    right: number
    top: number
    bottom: number
}

const STUB = 10
const HEAD = 6

type Point = [number, number]

const route = (x1: number, y1: number, x2: number, y2: number, out: number, into: number) => {
    const a = x1 + out * STUB
    const b = x2 - into * STUB
    // 同じ側どうし（開始→開始、終了→終了）は外側を回る。
    if (out !== into) {
        const x = out > 0 ? Math.max(a, b) : Math.min(a, b)
        return [
            [x, y1],
            [x, y2],
        ]
    }
    if ((b - a) * out >= 0) {
        return y1 === y2
            ? []
            : [
                  [b, y1],
                  [b, y2],
              ]
    }
    return null
}

/** 2 つのバーを、縦横の折れ線でつなぐ。 */
export const linkPath = (
    from: Rect,
    to: Rect,
    type: GanttLinkType = DEFAULT_LINK_TYPE,
    rowHeight = 36,
): LinkPath => {
    const [fromSide, toSide] = linkSides(type)
    const x1 = fromSide === "end" ? from.x + from.width : from.x
    const x2 = toSide === "end" ? to.x + to.width : to.x
    const y1 = from.y + from.height / 2
    const y2 = to.y + to.height / 2
    const out = fromSide === "end" ? 1 : -1
    /** 矢じりが向く方向。 */
    const into = toSide === "start" ? 1 : -1

    let between = route(x1, y1, x2, y2, out, into) as Point[] | null
    if (!between) {
        // 行き先が手前にあるときは、行の境目を通って戻る。
        const a = x1 + out * STUB
        const b = x2 - into * STUB
        const gap = y1 + ((y2 < y1 ? -1 : 1) * rowHeight) / 2
        between = [
            [a, y1],
            [a, gap],
            [b, gap],
            [b, y2],
        ]
    }
    const points: Point[] = [[x1, y1], ...between, [x2, y2]]

    const half = Math.floor((points.length - 1) / 2)
    const p = points[half] as Point
    const q = points[half + 1] as Point
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const back = x2 - into * HEAD
    return {
        d: points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(""),
        head: `M${x2} ${y2}L${back} ${y2 - 4}L${back} ${y2 + 4}Z`,
        middle: { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 },
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
    }
}
