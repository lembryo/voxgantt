import { describe, expect, it } from "vitest"
import { hasOverlap, indexBars, rangeRect, taskRanges } from "../src/core/bars"
import { readableText } from "../src/core/color"
import {
    addDays,
    countDays,
    formatDay,
    monthStart,
    parseDay,
    startFromDuration,
    weekdayOf,
} from "../src/core/dates"
import { findDrop } from "../src/core/drop"
import { createsCycle, linkPath, linkSides, linkTypeOf, pickLinkType } from "../src/core/links"
import {
    addTask,
    diffGanttData,
    duplicateTask,
    moveTask,
    removeBar,
    removeTask,
    saveEvent,
    updateBar,
    updateTask,
} from "../src/core/operations"
import { buildTimeline, moveRange, resizeRange, type TimelineOptions } from "../src/core/timeline"
import { buildTree, subtreeIds, visibleNodes } from "../src/core/tree"
import type { GanttData, GanttTask } from "../src/types"

const day = (value: string) => parseDay(value) as number
const ids = (tasks: { id: string }[]) => tasks.map((task) => task.id).join(" ")

describe("dates", () => {
    it("日付と日番号を行き来できる", () => {
        for (const date of ["1969-12-31", "1970-01-01", "2024-02-29", "2026-12-31"]) {
            expect(formatDay(day(date))).toBe(date)
        }
    })

    it.each(["2026-02-30", "2026-13-01", "2026-5-1", "", "x", null, undefined, 5])(
        "読めない日付 %s は null",
        (value) => expect(parseDay(value)).toBeNull(),
    )

    it("曜日を求める（1970 年より前も）", () => {
        expect(weekdayOf(day("2026-05-10"))).toBe(0)
        expect(weekdayOf(day("1969-12-28"))).toBe(0)
    })

    it("月の初日は年をまたげる", () => {
        expect(formatDay(monthStart(day("2026-12-15"), 1))).toBe("2027-01-01")
        expect(formatDay(monthStart(day("2026-01-15"), -1))).toBe("2025-12-01")
    })

    it("日数を足す・数える", () => {
        expect(addDays("2026-02-27", 2)).toBe("2026-03-01")
        expect(countDays("2026-05-01", "2026-05-01")).toBe(1)
        expect(() => addDays("2026/05/01", 1)).toThrow(RangeError)
    })

    it("終了日から日数をさかのぼる", () => {
        const weekend = (date: string) => [0, 6].includes(weekdayOf(day(date)))
        expect(startFromDuration("2026-05-15", 5)).toBe("2026-05-11")
        expect(startFromDuration("2026-05-15", 6, weekend)).toBe("2026-05-08")
        // すべて休みでも止まる
        expect(startFromDuration("2026-05-15", 1, () => true)).toMatch(/^\d{4}-/)
    })
})

const timeline = (options: Partial<TimelineOptions> = {}) =>
    buildTimeline({
        scale: "day",
        start: day("2026-05-01"),
        end: day("2026-06-30"),
        columnWidth: 30,
        weekStartsOn: 1,
        columnsPerMonth: 4,
        ...options,
    })

describe("timeline", () => {
    it("日表示は 1 日 1 列", () => {
        const t = timeline()
        expect(t.columns).toHaveLength(61)
        expect(t.dayToX(day("2026-05-02"))).toBe(30)
        expect(t.tiers[0]?.groups.map((g) => [g.from, g.to])).toEqual([
            [0, 30],
            [31, 60],
        ])
    })

    it("週表示は週の始まりにそろえる", () => {
        expect(formatDay(timeline({ scale: "week" }).start)).toBe("2026-04-27")
        expect(formatDay(timeline({ scale: "week", weekStartsOn: 0 }).start)).toBe("2026-04-26")
    })

    it("月表示は月を分けた列になり、月末まで含む", () => {
        const t = timeline({ scale: "month", start: day("2028-02-10"), end: day("2028-02-11") })
        expect(t.columns.map((c) => [formatDay(c.start), formatDay(c.end)])).toEqual([
            ["2028-02-01", "2028-02-07"],
            ["2028-02-08", "2028-02-14"],
            ["2028-02-15", "2028-02-21"],
            ["2028-02-22", "2028-02-29"],
        ])
        expect(timeline({ scale: "month", columnsPerMonth: 1 }).columns).toHaveLength(2)
    })

    it.each(["day", "week", "month"] as const)("%s 表示で dayToX と xToDay は逆になる", (scale) => {
        const t = timeline({ scale })
        for (let d = t.start; d <= t.end; d++) expect(t.xToDay(t.dayToX(d))).toBeCloseTo(d, 6)
    })

    it("終わりが始まりより前でも、1 列は作る", () => {
        expect(timeline({ end: day("2020-01-01") }).columns).toHaveLength(1)
    })

    it("極端に長い期間でも列の数に上限がある", () => {
        expect(timeline({ end: day("9999-12-31") }).columns.length).toBeLessThanOrEqual(40_000)
    })
})

describe("バーの移動と伸縮", () => {
    const range = { start: day("2026-05-10"), end: day("2026-05-14") }
    const show = (r: { start: number; end: number }) => [formatDay(r.start), formatDay(r.end)]

    it("移動しても日数は変わらない", () => {
        expect(show(moveRange(timeline(), range, 44, "day"))).toEqual(["2026-05-11", "2026-05-15"])
        const month = timeline({ scale: "month" })
        const moved = moveRange(month, range, 100, "day")
        expect(moved.end - moved.start).toBe(4)
    })

    it("期間の外へは出ない", () => {
        expect(show(moveRange(timeline(), range, -9999, "day"))[0]).toBe("2026-05-01")
        expect(show(moveRange(timeline(), range, 9999, "day"))[1]).toBe("2026-06-30")
    })

    it("はみ出しているバーを少し動かしても、急に中へ飛ばない", () => {
        const outside = { start: day("2026-04-20"), end: day("2026-05-05") }
        const moved = moveRange(timeline(), outside, 30, "day")
        expect(moved.end - moved.start).toBe(15)
        expect(moved.start).toBeGreaterThanOrEqual(outside.start)
    })

    it("伸縮は 1 日より短くならない", () => {
        expect(show(resizeRange(timeline(), range, "end", -9999, "day"))[1]).toBe("2026-05-10")
        expect(show(resizeRange(timeline(), range, "start", 9999, "day"))[0]).toBe("2026-05-14")
        expect(show(resizeRange(timeline(), range, "end", 60, "day"))[1]).toBe("2026-05-16")
    })

    it("列に合わせる刻みでは、週の境目に吸い付く", () => {
        const week = timeline({ scale: "week", columnWidth: 70 })
        expect(show(moveRange(week, range, 40, "column"))[0]).toBe("2026-05-11")
        expect(show(resizeRange(week, range, "end", 60, "column"))[1]).toBe("2026-05-17")
    })

    it("動かしていなければ、そのまま返す", () => {
        expect(moveRange(timeline(), range, 0, "column")).toBe(range)
        expect(resizeRange(timeline(), range, "end", 0, "column")).toBe(range)
    })
})

const task = (id: string, parentId?: string): GanttTask => ({ id, name: id, parentId })
const TASKS = [
    task("a"),
    task("a1", "a"),
    task("a2", "a"),
    task("a21", "a2"),
    task("b"),
    task("b1", "b"),
]

describe("tree", () => {
    it("親の直後に子を並べ、深さを付ける", () => {
        const { nodes } = buildTree([task("a1", "a"), task("b"), task("a"), task("a11", "a1")])
        expect(nodes.map((n) => `${n.task.id}:${n.depth}`)).toEqual(["b:0", "a:0", "a1:1", "a11:2"])
    })

    it("親がいない行と、輪になった行も消さない", () => {
        const tree = buildTree([task("x", "none"), task("p", "q"), task("q", "p"), task("s", "s")])
        expect(tree.nodes.map((n) => n.task.id).sort()).toEqual(["p", "q", "s", "x"])
        expect(tree.byId.get("p")?.parentId).toBeNull()
    })

    it("深い階層でも落ちない", () => {
        const deep = Array.from({ length: 20_000 }, (_, i) =>
            task(`${i}`, i ? `${i - 1}` : undefined),
        )
        expect(buildTree(deep).nodes).toHaveLength(20_000)
    })

    it("たたんだ行の子孫を隠す", () => {
        const tree = buildTree(TASKS)
        expect(visibleNodes(tree, new Set(["a2", "b"])).map((n) => n.task.id)).toEqual([
            "a",
            "a1",
            "a2",
            "b",
        ])
        expect(subtreeIds(tree, "a")).toEqual(["a", "a1", "a2", "a21"])
    })
})

const bar = (id: string, taskId: string, start: string, end: string) => ({ id, taskId, start, end })

describe("bars", () => {
    it("重なるバーだけを段に分ける", () => {
        const { byId } = indexBars([
            bar("x", "a", "2026-05-01", "2026-05-05"),
            bar("y", "a", "2026-05-05", "2026-05-08"),
            bar("z", "a", "2026-05-06", "2026-05-07"),
            bar("w", "a", "2026-05-09", "2026-05-10"),
        ])
        const lane = (id: string) => [byId.get(id)?.lane, byId.get(id)?.lanes]
        expect([lane("x"), lane("y"), lane("z"), lane("w")]).toEqual([
            [0, 2],
            [1, 2],
            [0, 2],
            [0, 1],
        ])
    })

    it("日付が逆なら入れ替え、読めなければ除く", () => {
        const { byId } = indexBars([
            bar("x", "a", "2026-05-05", "2026-05-01"),
            bar("y", "a", "bad", "2026-05-01"),
        ])
        expect(byId.get("x")?.start).toBe(day("2026-05-01"))
        expect(byId.has("y")).toBe(false)
    })

    it("親の期間は、子孫のバーから求める", () => {
        const index = indexBars([
            bar("x", "a1", "2026-05-03", "2026-05-05"),
            bar("y", "a21", "2026-05-10", "2026-05-12"),
            bar("z", "a2", "2026-05-01", "2026-05-02"),
        ])
        const ranges = taskRanges(buildTree(TASKS), index)
        expect(ranges.get("a")).toEqual({
            start: day("2026-05-01"),
            end: day("2026-05-12"),
            own: false,
        })
        expect(ranges.get("a2")).toMatchObject({ end: day("2026-05-02"), own: true })
        expect(ranges.has("b")).toBe(false)
    })

    it("重なりを調べる（自分は除く）", () => {
        const index = indexBars([bar("x", "a", "2026-05-01", "2026-05-05")])
        const at = (start: string, end: string) => ({ start: day(start), end: day(end) })
        expect(hasOverlap(index, "a", at("2026-05-05", "2026-05-06"))).toBe(true)
        expect(hasOverlap(index, "a", at("2026-05-06", "2026-05-06"))).toBe(false)
        expect(hasOverlap(index, "a", at("2026-05-05", "2026-05-06"), "x")).toBe(false)
    })

    it("期間の外にはみ出す部分を切る", () => {
        const size = { rowHeight: 36, barHeight: 20 }
        const at = (start: string, end: string) =>
            rangeRect(timeline(), { start: day(start), end: day(end) }, 1, size)
        expect(at("2026-04-01", "2026-05-02")).toEqual({
            x: 0,
            y: 44,
            width: 60,
            height: 20,
            clippedStart: true,
            clippedEnd: false,
        })
        expect(at("2026-04-01", "2026-04-02")).toBeNull()
    })
})

describe("links", () => {
    it("種類と、付く側を行き来できる", () => {
        for (const type of [
            "finish-to-start",
            "start-to-start",
            "finish-to-finish",
            "start-to-finish",
        ] as const) {
            expect(linkTypeOf(...linkSides(type))).toBe(type)
        }
    })

    it("許されていない種類は、出発側が同じ種類に替える", () => {
        expect(pickLinkType(["finish-to-start"], "end", "end")).toBe("finish-to-start")
        expect(pickLinkType(["finish-to-start"], "start", "start")).toBeNull()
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

    it("どの向きでも、線はバーの端で始まり端で終わる", () => {
        const from = { x: 100, y: 0, width: 50, height: 20 }
        for (const x of [0, 100, 155, 300]) {
            for (const y of [0, 36, -36]) {
                const { d } = linkPath(from, { x, y, width: 50, height: 20 })
                expect(d.startsWith("M150 10")).toBe(true)
                expect(d.endsWith(`L${x} ${y + 10}`)).toBe(true)
                expect(d).not.toContain("NaN")
            }
        }
    })
})

const DATA: GanttData = {
    tasks: TASKS,
    bars: [
        bar("x", "a1", "2026-05-01", "2026-05-02"),
        bar("y", "a21", "2026-05-03", "2026-05-04"),
        bar("z", "b1", "2026-05-05", "2026-05-06"),
    ],
    links: [
        { id: "l1", from: "x", to: "y" },
        { id: "l2", from: "y", to: "z" },
    ],
}

describe("operations", () => {
    it("行を足す位置", () => {
        const add = (parentId: string | undefined, place = {}) =>
            ids(addTask(DATA, task("n", parentId), place).tasks)
        expect(add(undefined)).toBe("a a1 a2 a21 b b1 n")
        expect(add("a")).toBe("a a1 a2 a21 n b b1")
        expect(add("a", { first: true })).toBe("a n a1 a2 a21 b b1")
        expect(add("a", { afterId: "a1" })).toBe("a a1 n a2 a21 b b1")
        expect(add(undefined, { afterId: "a" })).toBe("a a1 a2 a21 n b b1")
    })

    it("行を消すと、子孫・バー・矢印も消える", () => {
        const next = removeTask(DATA, "a2")
        expect(ids(next.tasks)).toBe("a a1 b b1")
        expect(ids(next.bars)).toBe("x z")
        expect(next.links).toEqual([])
        expect(removeTask(DATA, "none")).toBe(DATA)
    })

    it("行を複製すると、内側の矢印だけが付いてくる", () => {
        let n = 0
        const result = duplicateTask(
            DATA,
            "a",
            (kind) => `${kind}${++n}`,
            (name) => `${name}+`,
        )
        const next = result?.data as GanttData
        expect(ids(next.tasks)).toBe("a a1 a2 a21 task1 task2 task3 task4 b b1")
        expect(next.tasks[4]?.name).toBe("a+")
        expect(next.tasks[7]?.parentId).toBe("task3")
        expect(next.bars).toHaveLength(5)
        expect(next.links).toHaveLength(3)
        expect(next.links?.[2]).toMatchObject({ from: next.bars[3]?.id, to: next.bars[4]?.id })
    })

    it("行を移す", () => {
        const move = (id: string, target: string, position: "before" | "after" | "inside") =>
            moveTask(DATA, id, target, position)
        expect(ids(move("b", "a", "before").tasks)).toBe("b b1 a a1 a2 a21")
        expect(ids(move("a1", "a", "after").tasks)).toBe("a a2 a21 a1 b b1")
        const inside = move("a1", "b", "inside")
        expect(ids(inside.tasks)).toBe("a a2 a21 b b1 a1")
        expect(inside.tasks.at(-1)?.parentId).toBe("b")
        // 自分の子孫の中へは移せない。同じ場所なら何も変えない。
        expect(move("a", "a21", "inside")).toBe(DATA)
        expect(move("a1", "a2", "before")).toBe(DATA)
        expect(move("a2", "a", "inside")).toBe(DATA)
    })

    it("変わらない更新では、同じデータを返す", () => {
        expect(updateTask(DATA, "a", { name: "a" })).toBe(DATA)
        expect(updateBar(DATA, "none", { label: "x" })).toBe(DATA)
        expect(updateBar(DATA, "x", { label: "x" }).bars[0]?.label).toBe("x")
        expect(DATA.bars[0]).not.toHaveProperty("label")
    })

    it("バーを消すと、つながる矢印も消える", () => {
        expect(removeBar(DATA, "x").links).toHaveLength(1)
    })

    it("行事を書き換えるとき、無くなった項目を残さない", () => {
        const event = { id: "e", date: "2026-05-01", title: "t", color: "red" }
        const first = saveEvent(DATA, event)
        const next = saveEvent(first, { id: "e", date: "2026-05-01", title: "t" })
        expect(next.events?.[0]?.color).toBeUndefined()
        expect(saveEvent(first, { ...event })).toBe(first)
    })

    it("差分を取り出す", () => {
        const next = moveTask(
            updateBar(removeTask(DATA, "a2"), "x", { label: "n" }),
            "b",
            "a",
            "before",
        )
        const diff = diffGanttData(DATA, next)
        expect(ids(diff.tasks.removed)).toBe("a2 a21")
        expect(diff.tasks.reordered).toBe(true)
        expect(ids(diff.bars.updated)).toBe("x")
        expect(ids(diff.links.removed)).toBe("l1 l2")
        expect(diffGanttData(DATA, removeTask(DATA, "a2")).tasks.reordered).toBe(false)
    })
})

describe("行のドラッグ先", () => {
    const tree = buildTree(TASKS)
    const drop = (id: string, offset: number, scope: "any" | "siblings" = "any") => {
        const result = findDrop(tree, tree.nodes, id, offset, scope)
        return result && `${result.position} ${result.targetId} @${result.line}`
    }

    it("行の上・中・下で変わる", () => {
        expect(drop("b", 1.1)).toBe("before a1 @1")
        expect(drop("b", 1.5)).toBe("inside a1 @1")
        expect(drop("b", 1.9)).toBe("after a1 @2")
    })

    it("開いた親の下端は、最初の子の前になる", () => {
        expect(drop("b", 0.9)).toBe("before a1 @1")
        expect(drop("a1", 0.9)).toBeNull()
    })

    it("自分と子孫の上には置けない。下の余白は末尾になる", () => {
        expect(drop("a", 3.5)).toBeNull()
        expect(drop("a", 20)).toBe("after b @6")
    })

    it("兄弟の中だけに限る", () => {
        expect(drop("a", 5.9, "siblings")).toBe("after b @6")
        expect(drop("a1", 3.9, "siblings")).toBe("after a2 @4")
        expect(drop("a1", 5, "siblings")).toBeNull()
    })
})

it("背景に合わせて文字の色を選ぶ", () => {
    expect(readableText("#fff")).toBe("#1f2328")
    expect(readableText("#1a3a8f")).toBe("#ffffff")
    expect(readableText("rebeccapurple")).toBeUndefined()
})
