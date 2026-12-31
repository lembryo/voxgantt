import { describe, expect, it } from "vitest"
import { barRange, hasOverlap, indexBars, taskRanges } from "../src/model/bars"
import { readableText } from "../src/model/color"
import {
    addDays,
    countDays,
    formatDay,
    monthStart,
    parseDay,
    startFromDuration,
    weekdayOf,
} from "../src/model/dates"
import { findDrop } from "../src/model/drop"
import { barRect, layoutRows, rangeRect } from "../src/model/layout"
import { createsCycle, linkPath, linkSides, linkTypeOf, pickLinkType } from "../src/model/links"
import {
    deleteBars,
    deleteTask,
    diffGanttData,
    duplicateTask,
    insertTask,
    moveTask,
    stepTarget,
    upsert,
} from "../src/model/operations"
import { buildTimeline, moveRange, resizeRange, type TimelineOptions } from "../src/model/timeline"
import { ancestorIds, buildTree, siblingIds, subtree, visibleNodes } from "../src/model/tree"
import type { GanttData, GanttTask } from "../src/types"

const day = (date: string) => parseDay(date) as number
const range = (start: string, end: string) => ({ start: day(start), end: day(end) })
const task = (id: string, parentId?: string): GanttTask => ({ id, name: id, parentId })
const ids = (tasks: GanttTask[]) => tasks.map(({ id }) => id).join(" ")

const timelineOf = (options: Partial<TimelineOptions> = {}) =>
    buildTimeline({
        scale: "day",
        ...range("2026-05-01", "2026-05-31"),
        columnWidth: 10,
        weekStartsOn: 1,
        columnsPerWeek: 1,
        columnsPerMonth: 4,
        ...options,
    })

describe("日付", () => {
    it("日番号と行き来できる", () => {
        for (const date of ["1970-01-01", "2024-02-29", "1969-12-31"]) {
            expect(formatDay(day(date))).toBe(date)
        }
    })
    it("存在しない日付や、形の違う値は null", () => {
        const values = [
            "0099-01-01",
            "2026-02-30",
            "2026-13-01",
            "2026-5-1",
            "2026-05-01T00:00",
            "",
            null,
            5,
        ]
        for (const value of values) expect(parseDay(value)).toBeNull()
    })
    it("曜日と月初は、1970 年より前や年またぎでも正しい", () => {
        expect(weekdayOf(day("2026-05-01"))).toBe(5)
        expect(weekdayOf(day("1969-12-28"))).toBe(0)
        expect(formatDay(monthStart(day("2026-12-15"), 1))).toBe("2027-01-01")
        expect(formatDay(monthStart(day("2026-01-31"), -1))).toBe("2025-12-01")
    })
    it("日数を足し、数える", () => {
        expect(addDays("2026-02-27", 2)).toBe("2026-03-01")
        expect(countDays("2026-05-01", "2026-05-01")).toBe(1)
        expect(() => addDays("bad", 1)).toThrow(RangeError)
    })
    it("終わりから日数をさかのぼる。休みは数えない", () => {
        const weekend = (date: string) => [0, 6].includes(weekdayOf(day(date)))
        expect(startFromDuration("2026-05-11", 3)).toBe("2026-05-09")
        expect(startFromDuration("2026-05-11", 3, weekend)).toBe("2026-05-07")
        expect(startFromDuration("2026-05-11", 2.5)).toBe("2026-05-09")
        // すべて休みでも止まる
        expect(startFromDuration("2026-05-11", 1, () => true) < "2026-05-11").toBe(true)
    })
})

describe("目盛り", () => {
    it("日表示は 1 日 1 列", () => {
        const timeline = timelineOf()
        expect(timeline.columns).toHaveLength(31)
        expect(timeline.xOf(day("2026-05-03"))).toBe(20)
        expect(timeline.dayAt(25)).toBe(day("2026-05-03") + 0.5)
    })
    it("週表示は週の始まりにそろえ、2 列に分けられる", () => {
        const week = timelineOf({ scale: "week" })
        expect(formatDay(week.start)).toBe("2026-04-27")
        expect(formatDay(week.end)).toBe("2026-05-31")
        const half = timelineOf({ scale: "week", columnsPerWeek: 2 })
        expect(half.columns.slice(0, 3).map(({ start }) => formatDay(start))).toEqual([
            "2026-04-27",
            "2026-04-30",
            "2026-05-04",
        ])
        expect(half.xOf(day("2026-04-30"))).toBe(10)
    })
    it("月表示は、列ごとに日数が違っても行き来できる", () => {
        const timeline = timelineOf({ scale: "month", end: day("2026-06-10") })
        expect(timeline.columns).toHaveLength(8)
        expect(formatDay(timeline.end)).toBe("2026-06-30")
        for (let d = timeline.start; d <= timeline.end; d++) {
            expect(timeline.dayAt(timeline.xOf(d))).toBeCloseTo(d)
        }
        expect(timeline.tiers.map(({ unit }) => unit)).toEqual(["year", "month"])
    })
    it("終わりが前でも 1 列は作り、極端に長くても固まらない", () => {
        expect(timelineOf({ end: day("2020-01-01") }).columns).toHaveLength(1)
        expect(timelineOf({ end: day("9999-12-31") }).columns.length).toBeLessThanOrEqual(40_000)
    })
})

describe("ドラッグした距離から期間を求める", () => {
    const bar = range("2026-05-10", "2026-05-14")
    const timeline = timelineOf()

    it("移しても日数は変わらず、期間の外へは出ない", () => {
        expect(moveRange(timeline, bar, 24, "day")).toEqual(range("2026-05-12", "2026-05-16"))
        expect(moveRange(timeline, bar, -999, "day")).toEqual(range("2026-05-01", "2026-05-05"))
        expect(moveRange(timeline, bar, 999, "day")).toEqual(range("2026-05-27", "2026-05-31"))
    })
    it("はみ出しているバーを、急に中へ飛ばさない", () => {
        const outside = range("2026-04-20", "2026-05-03")
        expect(moveRange(timeline, outside, 1, "day")).toEqual(outside)
    })
    it("伸縮は 1 日より短くならない", () => {
        expect(resizeRange(timeline, bar, "start", 999, "day")).toEqual(
            range("2026-05-14", "2026-05-14"),
        )
        expect(resizeRange(timeline, bar, "end", -999, "day")).toEqual(
            range("2026-05-10", "2026-05-10"),
        )
        expect(resizeRange(timeline, bar, "end", 30, "day")).toEqual(
            range("2026-05-10", "2026-05-17"),
        )
    })
    it("列に合わせると、週の境目に吸い付く", () => {
        const week = timelineOf({ scale: "week" })
        expect(moveRange(week, bar, 1, "column").start).toBe(day("2026-05-11"))
        expect(resizeRange(week, bar, "end", 1, "column").end).toBe(day("2026-05-17"))
    })
})

describe("行の木", () => {
    const tree = buildTree([
        task("a"),
        task("c"),
        task("a1", "a"),
        task("a2", "a"),
        task("x", "a1"),
    ])

    it("親の直後に子を並べる", () => {
        expect(tree.nodes.map(({ task, depth }) => `${task.id}${depth}`).join(" ")).toBe(
            "a0 a11 x2 a21 c0",
        )
        expect(tree.byId.get("a")?.size).toBe(4)
    })
    it("子孫・先祖・兄弟を引ける", () => {
        expect(subtree(tree, "a").map(({ task }) => task.id)).toEqual(["a", "a1", "x", "a2"])
        expect(subtree(tree, "none")).toEqual([])
        expect(ancestorIds(tree, "x")).toEqual(["a1", "a"])
        expect(siblingIds(tree, "a2")).toEqual(["a1", "a2"])
    })
    it("いない親、自分が親、輪になった行も隠さない", () => {
        const broken = buildTree([
            task("lost", "none"),
            task("self", "self"),
            task("p", "q"),
            task("q", "p"),
        ])
        expect(broken.nodes).toHaveLength(4)
        expect(broken.byId.get("p")?.parentId).toBeNull()
        expect(broken.byId.get("q")?.parentId).toBe("p")
    })
    it("とても深くても落ちない", () => {
        const deep = Array.from({ length: 20_000 }, (_, i) => task(`${i}`, `${i - 1}`))
        expect(buildTree(deep).nodes.at(-1)?.depth).toBe(19_999)
    })
    it("たたんだ行の子孫を除く", () => {
        const visible = (collapsed: string[]) =>
            visibleNodes(tree, new Set(collapsed)).map(({ task }) => task.id)
        expect(visible(["a1"])).toEqual(["a", "a1", "a2", "c"])
        expect(visible(["a", "a1"])).toEqual(["a", "c"])
        // 子の無い行をたたんでも変わらない
        expect(visible(["c"])).toHaveLength(5)
    })
})

describe("バーと行の配置", () => {
    const bars = indexBars([
        { id: "1", taskId: "a1", start: "2026-05-01", end: "2026-05-05" },
        { id: "2", taskId: "a1", start: "2026-05-05", end: "2026-05-08" },
        { id: "3", taskId: "a1", start: "2026-05-06", end: "2026-05-07" },
        { id: "4", taskId: "c", start: "2026-05-20", end: "2026-05-10" },
        { id: "5", taskId: "c", start: "bad" },
    ])
    const tree = buildTree([task("a"), task("a1", "a"), task("c")])
    const layout = layoutRows(tree.nodes, bars, { rowHeight: 36, barHeight: 20 })

    it("重なるバーは段を分け、空いた段を使い回す", () => {
        const lanes = bars.byTask.get("a1")?.bars.map(({ bar, lane }) => `${bar.id}:${lane}`)
        expect(lanes).toEqual(["1:0", "2:1", "3:0"])
        expect(bars.byTask.get("a1")?.lanes).toBe(2)
    })
    it("逆の日付は入れ替え、読めないバーは除く。印は 1 日だけを占める", () => {
        expect(bars.byId.get("4")).toMatchObject(range("2026-05-10", "2026-05-20"))
        expect(bars.byId.has("5")).toBe(false)
        const bar = { start: "2026-05-01", end: "2026-05-09", milestone: true }
        expect(barRange(bar)).toEqual(range("2026-05-01", "2026-05-01"))
    })
    it("重なる行は高くなり、バーの高さは変わらない", () => {
        expect(layout.rows.map(({ height }) => height)).toEqual([36, 52, 36])
        const rects = ["1", "2"].map((id) => {
            const placed = bars.byId.get(id)
            return placed && barRect(timelineOf(), layout, placed)
        })
        expect(rects[0]).toMatchObject({ y: 40, height: 20 })
        expect(rects[1]).toMatchObject({ y: 64, height: 20 })
    })
    it("高さから行を引ける", () => {
        expect(layout.at(87)?.index).toBe(1)
        expect(layout.at(88)?.index).toBe(2)
        expect(layout.at(-1)).toBeUndefined()
        expect(layout.at(124)).toBeUndefined()
    })
    it("表示する期間からはみ出す部分を切る", () => {
        const [row] = layout.rows
        if (!row) throw new Error()
        const rect = (start: string, end: string) =>
            rangeRect(timelineOf(), layout, row, range(start, end))
        expect(rect("2026-04-20", "2026-05-02")).toMatchObject({
            x: 0,
            width: 20,
            clippedStart: true,
            clippedEnd: false,
        })
        expect(rect("2026-04-01", "2026-04-30")).toBeNull()
    })
    it("親の期間は子孫のバーから求める", () => {
        const ranges = taskRanges(tree, bars)
        expect(ranges.get("a")).toEqual({ ...range("2026-05-01", "2026-05-08"), own: false })
        expect(ranges.get("a1")?.own).toBe(true)
    })
    it("重なりを調べる。自分は除く", () => {
        expect(hasOverlap(bars, "c", range("2026-05-20", "2026-05-25"))).toBe(true)
        expect(hasOverlap(bars, "c", range("2026-05-21", "2026-05-25"))).toBe(false)
        expect(hasOverlap(bars, "c", range("2026-05-20", "2026-05-25"), "4")).toBe(false)
    })
})

describe("矢印", () => {
    it("種類と、付く端を行き来できる", () => {
        for (const type of ["FS", "SS", "FF", "SF"] as const) {
            const { from, to } = linkSides(type)
            expect(linkTypeOf(from, to)).toBe(type)
        }
    })
    it("使えない種類は、出発側が同じ種類に替える", () => {
        expect(pickLinkType(["FS"], "end", "end")).toBe("FS")
        expect(pickLinkType(["FS"], "start", "start")).toBeNull()
    })
    it("輪になる矢印を見つける", () => {
        const links = [
            { id: "1", from: "a", to: "b" },
            { id: "2", from: "b", to: "c" },
        ]
        expect(createsCycle(links, "c", "a")).toBe(true)
        expect(createsCycle(links, "a", "a")).toBe(true)
        expect(createsCycle(links, "a", "c")).toBe(false)
    })
    it("どの種類・向きでも、端から端までを縦と横の線だけで結ぶ", () => {
        const a = { x: 100, y: 0, width: 50, height: 20 }
        for (const x of [0, 90, 140, 155, 300]) {
            for (const y of [0, 36, 72]) {
                for (const type of ["FS", "SS", "FF", "SF"] as const) {
                    const b = { x, y, width: 50, height: 20 }
                    const { line, head, bounds } = linkPath(a, b, type)
                    const points = line
                        .slice(1)
                        .split("L")
                        .map((pair) => pair.split(" ").map(Number))
                    points.slice(1).forEach(([px, py], i) => {
                        const [qx, qy] = points[i] ?? []
                        expect(px === qx || py === qy).toBe(true)
                    })
                    const { from, to } = linkSides(type)
                    expect(points[0]?.[0]).toBe(from === "end" ? 150 : 100)
                    expect(head.startsWith(`M${to === "end" ? x + 50 : x} ${y + 10}`)).toBe(true)
                    expect(bounds.width).toBeGreaterThan(0)
                }
            }
        }
    })
})

describe("データの書き換え", () => {
    const data: GanttData = {
        tasks: [task("a"), task("a1", "a"), task("a2", "a"), task("b")],
        bars: [
            { id: "x", taskId: "a1", start: "2026-05-01" },
            { id: "y", taskId: "a2", start: "2026-05-02" },
            { id: "z", taskId: "b", start: "2026-05-03" },
        ],
        links: [
            { id: "xy", from: "x", to: "y" },
            { id: "yz", from: "y", to: "z" },
        ],
    }
    const tree = buildTree(data.tasks)
    const parents = ({ tasks }: GanttData) =>
        Object.fromEntries(tasks.map(({ id, parentId }) => [id, parentId]))

    it("行を足す", () => {
        const add = (position: "before" | "after" | "inside", targetId: string) =>
            insertTask(data, tree, { id: "n", name: "" }, { targetId, position })
        expect(ids(add("before", "a").tasks)).toBe("n a a1 a2 b")
        expect(ids(add("after", "a").tasks)).toBe("a a1 a2 n b")
        expect(ids(add("inside", "a").tasks)).toBe("a a1 a2 n b")
        expect(parents(add("inside", "a")).n).toBe("a")
        expect(ids(insertTask(data, tree, task("n")).tasks)).toBe("a a1 a2 b n")
    })
    it("行を子孫ごと移す", () => {
        const move = (id: string, targetId: string, position: "before" | "after" | "inside") =>
            moveTask(data, tree, id, targetId, position)
        expect(ids(move("a", "b", "after").tasks)).toBe("b a a1 a2")
        expect(ids(move("a", "b", "inside").tasks)).toBe("b a a1 a2")
        expect(parents(move("a", "b", "inside")).a).toBe("b")
        expect(parents(move("a1", "a", "after")).a1).toBeUndefined()
        expect(ids(move("a1", "a", "inside").tasks)).toBe("a a2 a1 b")
        // 動かない・子孫の中へは移せない
        expect(move("a2", "a1", "after")).toBe(data)
        expect(move("a", "a1", "inside")).toBe(data)
        expect(move("a", "a", "after")).toBe(data)
    })
    it("行を消すと、子孫・バー・矢印も消える", () => {
        const next = deleteTask(data, tree, "a")
        expect(ids(next.tasks)).toBe("b")
        expect(next.bars.map(({ id }) => id)).toEqual(["z"])
        expect(next.links).toEqual([])
        expect(deleteBars(data, () => false)).toBe(data)
    })
    it("行を複製すると、内側どうしの矢印だけが付いてくる", () => {
        let count = 0
        const copy = duplicateTask(data, tree, "a", "コピー", (kind) => `${kind}${count++}`)
        if (!copy) throw new Error()
        expect(ids(copy.data.tasks)).toBe("a a1 a2 task0 task1 task2 b")
        expect(parents(copy.data)).toMatchObject({ task1: "task0", task2: "task0" })
        expect(copy.data.bars).toHaveLength(5)
        expect(copy.data.links).toHaveLength(3)
        expect(copy.data.links?.at(-1)).toMatchObject({ from: "bar3", to: "bar4" })
    })
    it("値の無い項目を残さず、変わらなければ同じ配列を返す", () => {
        const list = [{ id: "e", title: "t", color: "red" as string | undefined }]
        expect(upsert(list, { id: "e", title: "t", color: undefined })[0]).toEqual({
            id: "e",
            title: "t",
        })
        expect(upsert(list, { id: "e", title: "t", color: "red" })).toBe(list)
    })
    it("1 段だけ動かす", () => {
        expect(stepTarget(tree, "a2", "up")).toEqual({ targetId: "a1", position: "before" })
        expect(stepTarget(tree, "a2", "down")).toBeNull()
        expect(stepTarget(tree, "a2", "indent")).toEqual({ targetId: "a1", position: "inside" })
        expect(stepTarget(tree, "a2", "outdent")).toEqual({ targetId: "a", position: "after" })
        expect(stepTarget(tree, "a", "outdent")).toBeNull()
    })
    it("差分を取り出す", () => {
        const [a, a1, a2, b] = data.tasks as [GanttTask, GanttTask, GanttTask, GanttTask]
        const renamed = { ...a, name: "新" }
        const next = { ...data, tasks: [renamed, a1, b, task("n")], bars: data.bars.slice(1) }
        const diff = diffGanttData(data, next)
        expect(diff.tasks).toEqual({
            added: [task("n")],
            updated: [renamed],
            removed: [a2],
            order: null,
        })
        expect(diff.bars.removed.map(({ id }) => id)).toEqual(["x"])
        expect(diffGanttData(data, { ...data, tasks: [b, a, a1, a2] }).tasks.order).toEqual([
            "b",
            "a",
            "a1",
            "a2",
        ])
        // 中身が同じ別のオブジェクトは、変更とみなさない
        expect(diffGanttData(data, structuredClone(data)).tasks.updated).toEqual([])
    })
})

describe("行のドラッグ先", () => {
    const tree = buildTree([
        task("a"),
        task("a1", "a"),
        task("a2", "a"),
        task("b"),
        task("b1", "b"),
    ])
    const layout = layoutRows(tree.nodes, null, { rowHeight: 40, barHeight: 20 })
    const drop = (id: string, y: number, canEnter: (id: string | null) => boolean = () => true) => {
        const found = findDrop(tree, layout, id, y, canEnter)
        return found && `${found.position} ${found.targetId} ${found.y}`
    }

    it("行の上・真ん中・下で変わる", () => {
        expect(drop("b", 42)).toBe("before a1 40")
        expect(drop("b", 60)).toBe("inside a1 40")
        expect(drop("b", 78)).toBe("after a1 80")
    })
    it("開いた親の下端は、最初の子の前", () => {
        expect(drop("b", 38)).toBe("before a1 40")
    })
    it("自分と子孫の上には置けず、下の余白は末尾になる", () => {
        expect(drop("a", 60)).toBeNull()
        expect(drop("a", 500)).toBe("after b 200")
    })
    it("移せない親を避けて、移せる先祖の前後を探す", () => {
        const rootOnly = (parentId: string | null) => parentId === null
        expect(drop("b", 20, rootOnly)).toBe("after a 120")
        expect(drop("b", 50, rootOnly)).toBe("before a 0")
        expect(drop("b", 110, rootOnly)).toBe("after a 120")
        expect(drop("b", 50, () => false)).toBeNull()
    })
})

it("背景に合わせて文字の色を選ぶ", () => {
    expect(readableText("#fff")).toBe("#1f2328")
    expect(readableText("#17855c")).toBe("#ffffff")
    expect(readableText("#e2711d")).toBe("#1f2328")
    expect(readableText("rebeccapurple")).toBeUndefined()
})
