import { describe, expect, it, vi } from "vitest"
import { createEngine } from "../src/engine/engine"
import { beginGesture, finishGesture, previewGesture, type Point } from "../src/engine/gestures"
import { handleKey } from "../src/engine/keyboard"
import { defaultMenuItems } from "../src/engine/menu"
import { formatDay } from "../src/model/dates"
import type { GanttBar, GanttData, GanttOptions, GanttTask } from "../src/types"

const task = (id: string, extra: Partial<GanttTask> = {}): GanttTask => ({ id, name: id, ...extra })
const bar = (
    id: string,
    taskId: string,
    start: string,
    end: string,
    extra: Partial<GanttBar> = {},
): GanttBar => ({ id, taskId, start, end, ...extra })

const DATA: GanttData = {
    tasks: [task("top"), task("parent"), task("child", { parentId: "parent" }), task("last")],
    bars: [
        bar("b1", "child", "2026-05-04", "2026-05-06"),
        bar("b2", "last", "2026-05-11", "2026-05-13"),
    ],
}

const COLUMN = 28
const ROW = 36
/** 5 月 date 日の列の、row 行目の真ん中。 */
const at = (date: number, row: number): Point => ({
    x: (date - 0.5) * COLUMN,
    y: (row + 0.5) * ROW,
})

/** 自分で状態を持つエンジン。画面は使わない。 */
const setup = (options: GanttOptions = {}) => {
    const onChange = vi.fn<NonNullable<GanttOptions["onChange"]>>()
    const onNotice = vi.fn<(message: string) => void>()
    const engine = createEngine({
        defaultData: DATA,
        locale: "ja",
        startDate: "2026-05-01",
        endDate: "2026-06-30",
        today: "2026-05-07",
        onChange,
        onNotice,
        ...options,
    })
    const { view, actions } = engine
    return {
        engine,
        view,
        actions,
        onChange,
        onNotice,
        data: () => view().data,
        find: (id: string) => view().data.bars.find((item) => item.id === id),
        key: (key: string, init: { altKey?: boolean; ctrlKey?: boolean } = {}) =>
            handleKey(
                { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...init },
                view(),
                actions,
            ),
        drag: (barId: string, from: Point, to: Point, copyKey = false) => {
            const gesture = beginGesture(view(), { barId, copyKey }, from)
            if (!gesture) return null
            const preview = previewGesture(view(), actions, gesture, from, to)
            finishGesture(preview, actions)
            return preview
        },
    }
}

/** 削除の確認など、非同期で進む処理を待つ。 */
const settle = () => new Promise((resolve) => setTimeout(resolve))

describe("履歴", () => {
    it("ホストが反映しなかった変更は、やり直しでも現れない", () => {
        let data = DATA
        let accept = true
        const options = (): GanttOptions => ({
            data,
            startDate: "2026-05-01",
            onChange: (next) => {
                if (accept) data = next
                engine.setOptions(options())
            },
        })
        const engine = createEngine(options())
        const { actions, view } = engine
        const move = (day: string) => actions.saveBar(bar("b1", "child", day, day), false)

        move("2026-05-05")
        accept = false
        move("2026-05-20")
        accept = true
        expect(view().canRedo).toBe(false)
        actions.undo()
        expect(data).toBe(DATA)
        actions.redo()
        expect(view().canRedo).toBe(false)
        actions.redo()
        expect(data.bars[0]?.start).toBe("2026-05-05")
    })
    it("元に戻すと、変わったものを選び、たたんだ親も開く", async () => {
        const { actions, view, key } = setup({ defaultCollapsedIds: [] })
        actions.placeBar("b1", { start: view().timeline.start, end: view().timeline.start })
        actions.toggleCollapse("parent")
        actions.select({ type: "task", id: "top" })
        actions.undo()
        expect(view().selection).toEqual({ type: "bar", id: "b1" })
        expect(view().collapsed.has("parent")).toBe(false)
        expect(view().state.reveal).toEqual({ type: "bar", id: "b1" })

        key("Delete")
        await settle()
        actions.undo()
        expect(view().selection).toEqual({ type: "bar", id: "b1" })
        actions.redo()
        expect(view().selection).toEqual({ type: "task", id: "child" })
    })
    it("イベントを元に戻すと、その日を見せる", () => {
        const { actions, view } = setup()
        actions.saveEvent({ id: "e", date: "2026-06-20", title: "x" }, true)
        actions.undo()
        const { reveal } = view().state
        expect(reveal?.type === "date" && formatDay(reveal.day)).toBe("2026-06-20")
    })
})

describe("見えないものの選択", () => {
    const selected: GanttOptions = { defaultSelection: { type: "bar", id: "b1" } }

    it("バーを隠すと、行の選択になり、バーは消されない", async () => {
        const { actions, view, key, data } = setup({ ...selected, confirm: () => false })
        actions.setShowBars(false)
        expect(view().selection).toEqual({ type: "task", id: "child" })
        key("Delete")
        await settle()
        expect(data()).toBe(DATA)
        actions.setShowBars(true)
        expect(view().selection).toEqual({ type: "bar", id: "b1" })
    })
    it("たたむと親の選択になり、続けて隣の行へ移れる", () => {
        const { actions, view, key } = setup(selected)
        actions.toggleCollapse("parent")
        expect(view().selection).toEqual({ type: "task", id: "parent" })
        key("ArrowDown")
        expect(view().selection).toEqual({ type: "task", id: "last" })
    })
    it("読み替えた行を選び直したら、開いてもその行のまま", () => {
        const { actions, view } = setup(selected)
        actions.toggleCollapse("parent")
        actions.select({ type: "task", id: "parent" })
        actions.toggleCollapse("parent")
        expect(view().selection).toEqual({ type: "task", id: "parent" })
    })
    it("片方の端が見えない矢印は、選択から外す", () => {
        const links = [{ id: "l", from: "b1", to: "b2" }]
        const { actions, view } = setup({
            defaultData: { ...DATA, links },
            defaultSelection: { type: "link", id: "l" },
        })
        expect(view().selection?.type).toBe("link")
        actions.toggleCollapse("parent")
        expect(view().selection).toBeNull()
    })
})

describe("変更とみなすもの", () => {
    it("独自の列は、文字を変えずに終えたら変更にならない", () => {
        const { actions, onChange, view } = setup({
            columns: [
                "name",
                {
                    id: "owner",
                    value: ({ task: own }) => own.data?.owner,
                    parse: (text, { task: own }) => ({ data: { ...own.data, owner: text } }),
                },
            ],
        })
        actions.startEditing("top", "owner")
        expect(actions.submitEditing("")).toBeNull()
        expect(view().state.editing).toBeNull()
        expect(onChange).not.toHaveBeenCalled()

        actions.startEditing("top", "owner")
        actions.submitEditing("佐藤")
        expect(onChange).toHaveBeenCalledOnce()
    })
    it("onBeforeChange が元のデータを返したら取り消し、null なら何も返さないのと同じ", () => {
        const onBeforeChange = vi.fn<NonNullable<GanttOptions["onBeforeChange"]>>()
        const { actions, onChange, data } = setup({ onBeforeChange })
        const move = () => actions.saveBar(bar("b1", "child", "2026-05-20", "2026-05-21"), false)
        onBeforeChange.mockImplementationOnce((_next, { previous }) => previous)
        expect(move()).toBe("")
        expect(data()).toBe(DATA)
        expect(onChange).not.toHaveBeenCalled()
        onBeforeChange.mockReturnValueOnce(null as never)
        expect(move()).toBeNull()
        expect(data().bars[0]?.start).toBe("2026-05-20")
    })
})

describe("保存できない理由", () => {
    it("初めから重なっているバーは、場所を変えない編集だけできる", () => {
        const bars = [
            bar("1", "last", "2026-05-01", "2026-05-05"),
            bar("2", "last", "2026-05-04", "2026-05-08"),
        ]
        const { actions, find } = setup({ defaultData: { ...DATA, bars }, allowOverlap: false })
        const [first] = bars as [GanttBar]
        expect(actions.saveBar({ ...first, label: "名前" }, false)).toBeNull()
        expect(find("1")?.label).toBe("名前")
        expect(actions.saveBar({ ...first, end: "2026-05-06" }, false)).toContain("重なっています")
    })
    it("外で消えたバーやイベントは、保存で復活しない", () => {
        const { actions, onChange } = setup()
        const gone = "この項目は、すでに削除されています。"
        expect(actions.saveBar(bar("x", "last", "2026-05-01", "2026-05-02"), false)).toBe(gone)
        expect(actions.saveBar(bar("x", "none", "2026-05-01", "2026-05-02"), true)).toBe(gone)
        expect(actions.saveEvent({ id: "x", date: "2026-05-01", title: "x" }, false)).toBe(gone)
        expect(onChange).not.toHaveBeenCalled()
    })
    it("日付が空なら、日付を求める", () => {
        const { actions } = setup()
        const message = "日付を正しく入力してください。"
        expect(actions.saveBar(bar("b1", "child", "", "2026-05-02"), false)).toBe(message)
        expect(actions.saveBar(bar("b1", "child", "2026-05-01", ""), false)).toBe(message)
        expect(actions.saveEvent({ id: "e", date: "", title: "x" }, true)).toBe(message)
    })
    it("決めた期間の外に置いたら、見えないことを伝える", () => {
        const { actions, onNotice } = setup()
        actions.saveBar(bar("b1", "child", "2026-06-29", "2026-07-03"), false)
        expect(onNotice).not.toHaveBeenCalled()
        actions.saveBar(bar("b1", "child", "2026-08-01", "2026-08-02"), false)
        expect(onNotice).toHaveBeenLastCalledWith("表示している期間の外にあります。")
    })
})

describe("編集禁止", () => {
    const locked: GanttOptions = {
        defaultData: {
            tasks: [...DATA.tasks, task("lock", { readOnly: true })],
            bars: [...DATA.bars, bar("own", "top", "2026-05-01", "2026-05-02", { readOnly: true })],
        },
        features: { barMoveRow: true },
    }
    const READ_ONLY = "編集できない項目です。"

    it("禁止の行へは、移すのもコピーも断り、理由を伝える", () => {
        const { drag, onNotice, onChange } = setup(locked)
        for (const copy of [false, true]) {
            onNotice.mockClear()
            expect(drag("b1", at(4, 2), at(4, 4), copy)?.blocked).toBe(true)
            expect(onNotice).toHaveBeenCalledWith(READ_ONLY)
        }
        expect(onChange).not.toHaveBeenCalled()
    })
    it("キーでの編集・移動・削除も、理由を伝える", () => {
        const { actions, key, onNotice, view } = setup(locked)
        actions.select({ type: "bar", id: "own" })
        const attempts: [string, { altKey?: boolean }?][] = [
            ["Enter"],
            ["Delete"],
            ["ArrowRight", { altKey: true }],
        ]
        for (const [name, init] of attempts) {
            onNotice.mockClear()
            key(name, init)
            expect(onNotice, name).toHaveBeenCalledWith(READ_ONLY)
        }
        // 自分は消せるが、中に消せないものがある行
        actions.select({ type: "task", id: "top" })
        key("Delete")
        expect(onNotice).toHaveBeenLastCalledWith("編集できない項目を含むため、削除できません。")
        expect(view().state.confirm).toBeNull()
    })
    it("全体が閲覧だけのときは、何も言わない", () => {
        const { actions, key, onNotice } = setup({ ...locked, readOnly: true })
        actions.select({ type: "task", id: "lock" })
        key("Enter")
        key("Delete")
        expect(onNotice).not.toHaveBeenCalled()
    })
    it("複製した行とバーは、編集も削除もできる", () => {
        const { actions, view, data } = setup(locked)
        actions.duplicateTask("lock")
        const id = view().selection?.id ?? ""
        expect(id).not.toBe("lock")
        expect(actions.canDeleteTask(id)).toBe(true)
        actions.duplicateTask("top")
        expect(data().bars.at(-1)).not.toHaveProperty("readOnly")
        expect(data().bars.find((item) => item.id === "own")?.readOnly).toBe(true)
    })
})

describe("同じ id の行", () => {
    const tasks = [task("a"), task("a", { name: "重複" }), task("b")]

    it("移す・足す・複製するときも、画面に出ていない行を失わない", () => {
        const names = (run: (actions: ReturnType<typeof setup>["actions"]) => void) => {
            const { actions, data } = setup({ defaultData: { tasks, bars: [] } })
            run(actions)
            return data().tasks.map(({ name }) => name)
        }
        expect(names((a) => a.moveTask("b", "a", "before"))).toEqual(["b", "a", "重複"])
        expect(names((a) => a.addTask({ targetId: "a", position: "after" }))).toHaveLength(4)
        expect(names((a) => a.duplicateTask("b"))).toHaveLength(4)
    })
})

describe("マウスを使わない操作", () => {
    const menu = ({ view, actions }: ReturnType<typeof setup>, target: string) => {
        const { bars, tree } = view()
        const own = bars.byId.get(target)?.bar
        const row = tree.byId.get(own?.taskId ?? target)?.task as GanttTask
        const items = own
            ? defaultMenuItems({ type: "bar", bar: own, task: row }, view(), actions)
            : defaultMenuItems({ type: "task", task: row }, view(), actions)
        return (id: string) => {
            const item = items.find((entry) => entry.id === id)
            if (!item || !("onSelect" in item)) throw new Error(`not found: ${id}`)
            item.onSelect()
        }
    }

    it("行のメニューからバーを作る。最後のバーの次の日か、今日から始まる", () => {
        const gantt = setup({ components: { BarEditor: null } })
        menu(gantt, "last")("addBar")
        expect(gantt.data().bars.at(-1)).toMatchObject({ taskId: "last", start: "2026-05-14" })
        menu(gantt, "top")("addBar")
        expect(gantt.data().bars.at(-1)).toMatchObject({ taskId: "top", start: "2026-05-07" })
    })
    it("バーのメニューから矢印を引き、消す", async () => {
        const gantt = setup()
        const { actions, key, data, view } = gantt
        menu(gantt, "b1")("linkFrom")
        key("Enter")
        expect(view().state.linking).toBe("b1")
        actions.select({ type: "bar", id: "b2" })
        key("Enter")
        expect(data().links).toMatchObject([{ from: "b1", to: "b2", type: "FS" }])
        expect(view().state.linking).toBeNull()

        menu(gantt, "b2")(`unlink:${data().links?.[0]?.id}`)
        await settle()
        expect(data().links).toEqual([])
    })
    it("つなげなければ選び直せ、Esc でやめられる", () => {
        const links = [{ id: "l", from: "b2", to: "b1" }]
        const { actions, key, view, onNotice } = setup({ defaultData: { ...DATA, links } })
        actions.startLink("b1")
        actions.select({ type: "bar", id: "b2" })
        key("Enter")
        expect(onNotice).toHaveBeenCalledWith("矢印が循環するため、つなげません。")
        expect(view().state.linking).toBe("b1")
        key("Escape")
        expect(view().state.linking).toBeNull()
        expect(view().selection).toEqual({ type: "bar", id: "b2" })
    })
})

describe("矢印の種類", () => {
    it("始まりからの種類だけでも、矢印モードで引ける", () => {
        const { drag, data } = setup({ linkTypes: ["SS"], defaultMode: "link" })
        drag("b1", at(4, 2), at(12, 3))
        expect(data().links).toMatchObject([{ from: "b1", to: "b2", type: "SS" }])
    })
    it("使える種類が無ければ、理由を伝える", () => {
        const { view, actions, onNotice, data } = setup({ linkTypes: ["SS"] })
        const from = at(6, 2)
        const gesture = beginGesture(view(), { barId: "b1", dot: "end", copyKey: false }, from)
        if (!gesture) throw new Error("not started")
        const preview = previewGesture(view(), actions, gesture, from, at(11, 3))
        expect(preview.blocked).toBe(true)
        finishGesture(preview, actions)
        expect(onNotice).toHaveBeenCalledWith("この種類の矢印は引けません。")
        expect(data()).toBe(DATA)
    })
    it("features が関数なら、引き出すバーを見て決める", () => {
        const { drag, data, view } = setup({
            features: { linkCreate: ({ bar: own }) => own?.id === "b1" },
            defaultMode: "link",
        })
        expect(view().offers("linkCreate")).toBe(true)
        expect(drag("b2", at(12, 3), at(4, 2))).toBeNull()
        drag("b1", at(4, 2), at(12, 3))
        expect(data().links).toHaveLength(1)
    })
})

describe("表示する期間と高さ", () => {
    it("期間が自動なら、最初のバーを前の月へ動かせる", () => {
        const defaultData = { ...DATA, bars: [bar("b1", "child", "2026-05-03", "2026-05-05")] }
        const { view, drag, find } = setup({ defaultData, startDate: undefined })
        expect(formatDay(view().timeline.start)).toBe("2026-04-01")
        const from = { x: view().timeline.xOf(view().firstDay as number) + 5, y: 2.5 * ROW }
        drag("b1", from, { ...from, x: from.x - COLUMN * 13 })
        expect(find("b1")?.start).toBe("2026-04-20")
    })
    it("バーが行の最小の高さより大きければ、行を高くする", () => {
        const { view } = setup({ rowHeight: 24, barHeight: 30 })
        expect(view().layout.rows.map(({ height }) => height)).toEqual([30, 30, 30, 30])
    })
})
