import type { GanttLink, GanttLinkType } from "../types"
import type { Rect } from "./layout"

/** バーのどちらの端か。 */
export type Side = "start" | "end"

export const DEFAULT_LINK_TYPES: GanttLinkType[] = ["FS", "SS", "FF"]

export const linkSides = (type: GanttLinkType = "FS"): { from: Side; to: Side } => ({
    from: type[0] === "F" ? "end" : "start",
    to: type[1] === "F" ? "end" : "start",
})

export const linkTypeOf = (from: Side, to: Side): GanttLinkType =>
    `${from === "end" ? "F" : "S"}${to === "end" ? "F" : "S"}`

/** 引いた端と着いた端に合う種類。使えない種類なら、出発側が同じ種類に替える。無ければ null。 */
export const pickLinkType = (
    allowed: GanttLinkType[],
    from: Side,
    to: Side,
): GanttLinkType | null => {
    const exact = linkTypeOf(from, to)
    if (allowed.includes(exact)) return exact
    return allowed.find((type) => linkSides(type).from === from) ?? null
}

/** 端を選ばずに引くとき、出発側にする端。使える種類が始まりからのものだけなら start。 */
export const defaultSide = (allowed: GanttLinkType[]): Side =>
    allowed.some((type) => linkSides(type).from === "end") ? "end" : "start"

/** from → to の矢印を足すと輪になるか。 */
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

type Point = [x: number, y: number]

export type LinkPath = {
    /** 線と、先端の三角の、SVG の path。 */
    line: string
    head: string
    /** 線の長さの真ん中。 */
    middle: { x: number; y: number }
    bounds: Rect
}

/** バーから曲がるまでに、まっすぐ出す長さ。 */
const STUB = 9
/** 引き返すときに、バーの上下に空けるすき間。 */
const DETOUR = 5
const HEAD = { length: 7, half: 4 }

const midpoint = (points: Point[]): { x: number; y: number } => {
    const lengths = points.slice(1).map(([x, y], i) => {
        const [px, py] = points[i] as Point
        return Math.abs(x - px) + Math.abs(y - py)
    })
    let rest = lengths.reduce((sum, length) => sum + length, 0) / 2
    for (const [i, length] of lengths.entries()) {
        const [x, y] = points[i] as Point
        const [nx, ny] = points[i + 1] as Point
        if (rest <= length && length > 0) {
            const t = rest / length
            return { x: x + (nx - x) * t, y: y + (ny - y) * t }
        }
        rest -= length
    }
    const [x, y] = points[0] as Point
    return { x, y }
}

/** 2 つの四角を、縦と横の線だけで結ぶ。 */
export const linkPath = (a: Rect, b: Rect, type?: GanttLinkType): LinkPath => {
    const { from, to } = linkSides(type)
    const x1 = from === "end" ? a.x + a.width : a.x
    const x2 = to === "end" ? b.x + b.width : b.x
    const y1 = a.y + a.height / 2
    const y2 = b.y + b.height / 2
    // out: 出発点から離れる向き。side: 到着点の外側の向き。
    const out = from === "end" ? 1 : -1
    const side = to === "end" ? 1 : -1
    const leave = x1 + out * STUB
    const arrive = x2 + side * STUB

    const points: Point[] = [[x1, y1]]
    if (out === side) {
        // SS と FF は、2 つのバーの外側を回る。
        const x = out > 0 ? Math.max(leave, arrive) : Math.min(leave, arrive)
        points.push([x, y1], [x, y2])
    } else if ((arrive - leave) * out >= 0) {
        points.push([leave, y1], [leave, y2])
    } else {
        // 相手が後ろにあるので、バーのすぐ外で引き返す。
        const y = y2 < y1 ? a.y - DETOUR : a.y + a.height + DETOUR
        points.push([leave, y1], [leave, y], [arrive, y], [arrive, y2])
    }
    points.push([x2, y2])

    const base = x2 + side * HEAD.length
    // 線の終わりを三角の根元にして、先端から線がはみ出さないようにする。
    const drawn = [...points.slice(0, -1), [base, y2] as Point]
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const left = Math.min(...xs)
    const top = Math.min(...ys)
    return {
        line: `M${drawn.map(([x, y]) => `${x} ${y}`).join("L")}`,
        head: `M${x2} ${y2}L${base} ${y2 - HEAD.half}V${y2 + HEAD.half}Z`,
        middle: midpoint(points),
        bounds: { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top },
    }
}
