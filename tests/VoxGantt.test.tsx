import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createRef, useState } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import {
    VoxGantt,
    type GanttChange,
    type GanttData,
    type VoxGanttHandle,
    type VoxGanttProps,
} from "../src"

/*
 * jsdom は大きさを測れないので、日程の左上が (0, 0) になる。
 * 1 日 = 30px、1 行 = 36px、期間は 5/1 から。
 */
const DATA: GanttData = {
    tasks: [
        { id: "p", name: "Parent" },
        { id: "a", name: "Alpha", parentId: "p" },
        { id: "b", name: "Beta", parentId: "p" },
        { id: "c", name: "Gamma" },
    ],
    bars: [
        { id: "x", taskId: "a", start: "2026-05-02", end: "2026-05-04", label: "X" },
        { id: "y", taskId: "b", start: "2026-05-06", end: "2026-05-08", label: "Y" },
        { id: "z", taskId: "b", start: "2026-05-11", end: "2026-05-12", label: "Z" },
    ],
    links: [{ id: "l", from: "x", to: "y" }],
    events: [{ id: "e", date: "2026-05-03", title: "Party" }],
}

const setup = (props: Partial<VoxGanttProps> = {}, initial = DATA) => {
    const onChange = vi.fn<(next: GanttData, change: GanttChange) => void>()
    const ref = createRef<VoxGanttHandle>()
    const Host = () => {
        const [data, setData] = useState(initial)
        return (
            <VoxGantt
                ref={ref}
                data={data}
                startDate="2026-05-01"
                endDate="2026-05-31"
                {...props}
                onChange={(next, change) => {
                    onChange(next, change)
                    setData(next)
                }}
            />
        )
    }
    const view = render(<Host />)
    const query = (selector: string) => view.container.querySelector(selector) as HTMLElement
    return {
        ...view,
        ref: ref as { current: VoxGanttHandle },
        onChange,
        query,
        user: userEvent.setup(),
        data: () => (ref.current as VoxGanttHandle).getData(),
        types: () => onChange.mock.calls.map(([, change]) => change.type),
        bar: (id: string) => query(`[data-vox-bar="${id}"]`),
        row: (id: string) => query(`[data-vox-task="${id}"]`),
        timeline: () => query(".vox-gantt-timeline"),
        scroller: () => query(".vox-gantt-scroller"),
    }
}

type Point = [x: number, y: number]
const at = ([clientX, clientY]: Point, rest = {}) => ({
    clientX,
    clientY,
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
    ...rest,
})

const drag = (el: Element, from: Point, to: Point, init = {}, end: "up" | "escape" = "up") => {
    fireEvent.pointerDown(el, at(from, init))
    fireEvent.pointerMove(window, at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], init))
    fireEvent.pointerMove(window, at(to, init))
    if (end === "escape") fireEvent.keyDown(window, { key: "Escape" })
    fireEvent.pointerUp(window, at(to, init))
}
const click = (el: Element, point: Point) => {
    fireEvent.pointerDown(el, at(point))
    fireEvent.pointerUp(window, at(point))
}
const find = (data: GanttData, id: string) => data.bars.find((bar) => bar.id === id)

describe("表示", () => {
    it("行・バー・矢印・行事を出す", () => {
        const t = setup()
        expect(t.row("p")).toHaveTextContent("Parent")
        expect(t.row("p")).toHaveTextContent("5/2")
        expect(t.row("p")).toHaveTextContent("5/12")
        expect(t.bar("x")).toHaveStyle({ left: "30px", width: "90px" })
        expect(t.query('[data-vox-link="l"]')).toBeInTheDocument()
        expect(screen.getByText("Party")).toBeInTheDocument()
    })

    it("データが無くても、日付が読めなくても落ちない", () => {
        setup({}, { tasks: [], bars: [] })
        expect(screen.getByText("No tasks yet")).toBeInTheDocument()
        const broken = setup(
            {},
            { tasks: DATA.tasks, bars: [{ id: "q", taskId: "a", start: "?", end: "" }] },
        )
        expect(broken.bar("q")).toBeNull()
    })

    it("言語と文言を変えられる", () => {
        setup({ locale: "ja", labels: { today: "きょう" } })
        expect(screen.getByRole("button", { name: "きょう" })).toBeInTheDocument()
        expect(screen.getByText("2026年5月")).toBeInTheDocument()
    })

    it("たたむと子が隠れ、開くと戻る", async () => {
        const t = setup()
        await t.user.click(within(t.row("p")).getByRole("button", { name: "Collapse" }))
        expect(t.row("a")).toBeNull()
        expect(t.bar("x")).toBeNull()
        act(() => t.ref.current.scrollToTask("a"))
        expect(t.row("a")).toBeInTheDocument()
    })

    it("目盛りとバーの表示を切り替える", async () => {
        const onScaleChange = vi.fn()
        const t = setup({ onScaleChange })
        await t.user.click(screen.getByRole("button", { name: "Week" }))
        expect(onScaleChange).toHaveBeenCalledWith("week")
        await t.user.click(screen.getByRole("button", { name: "Bars" }))
        expect(t.bar("x")).toBeNull()
    })

    it("ツールバーと状態表示を選べる", () => {
        const t = setup({ toolbar: ["today"], statusBar: false })
        expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Week" })).toBeNull()
        expect(t.query(".vox-gantt-status")).toHaveAttribute("data-hidden")
    })

    it("列とバーの中身を差し替えられる", () => {
        const t = setup({
            columns: [
                "name",
                { id: "count", header: "Count", value: ({ bars }) => bars.length },
                { id: "duration", header: "Len" },
            ],
            components: { BarContent: ({ label }) => <b data-testid="content">{label}!</b> },
        })
        expect(t.row("b")).toHaveTextContent("Beta27")
        expect(screen.getAllByTestId("content")[0]).toHaveTextContent("X!")
    })

    it("サーバー側で描画できる", () => {
        expect(renderToString(<VoxGantt defaultData={DATA} />)).toContain("Alpha")
    })

    it("行が多くても、見える分だけ描く", () => {
        const tasks = Array.from({ length: 3000 }, (_, i) => ({ id: `${i}`, name: `n${i}` }))
        const t = setup({}, { tasks, bars: [] })
        expect(t.container.querySelectorAll(".vox-gantt-row").length).toBeLessThan(60)
    })
})

describe("バーのドラッグ", () => {
    it("動かす・元に戻す・やり直す", async () => {
        const t = setup()
        drag(t.bar("x"), [60, 54], [120, 54])
        expect(find(t.data(), "x")).toMatchObject({ start: "2026-05-04", end: "2026-05-06" })
        expect(t.onChange).toHaveBeenCalledTimes(1)
        expect(t.onChange.mock.calls[0]?.[1]).toMatchObject({ id: "x", previous: DATA })
        await t.user.click(screen.getByRole("button", { name: /Undo/ }))
        expect(t.data()).toBe(DATA)
        await t.user.click(screen.getByRole("button", { name: /Redo/ }))
        expect(find(t.data(), "x")?.start).toBe("2026-05-04")
        expect(t.types()).toEqual(["bar.update", "undo", "redo"])
    })

    it("両端で伸縮する", () => {
        const t = setup()
        drag(t.bar("x").querySelector('[data-vox-edge="end"]') as Element, [119, 54], [149, 54])
        drag(t.bar("x").querySelector('[data-vox-edge="start"]') as Element, [31, 54], [1, 54])
        expect(find(t.data(), "x")).toMatchObject({ start: "2026-05-01", end: "2026-05-05" })
    })

    it("少しの動きはクリックとみなし、Esc で取り消せる", () => {
        const onBarClick = vi.fn()
        const t = setup({ onBarClick })
        drag(t.bar("x"), [60, 54], [62, 54])
        expect(onBarClick).toHaveBeenCalledTimes(1)
        expect(t.bar("x")).toHaveAttribute("data-selected")
        drag(t.bar("x"), [60, 54], [160, 54], {}, "escape")
        expect(t.onChange).not.toHaveBeenCalled()
    })

    it("別の行へは、許可したときだけ移る", () => {
        const fixed = setup()
        drag(fixed.bar("x"), [60, 54], [60, 126])
        expect(fixed.onChange).not.toHaveBeenCalled()
        fixed.unmount()
        const free = setup({ features: { barMoveRow: true } })
        drag(free.bar("x"), [60, 54], [60, 126])
        expect(find(free.data(), "x")?.taskId).toBe("c")
    })

    it("Ctrl+ドラッグでコピーする", () => {
        const t = setup({ createId: () => "new" })
        drag(t.bar("x"), [60, 54], [90, 126], { ctrlKey: true })
        expect(find(t.data(), "new")).toMatchObject({
            taskId: "c",
            start: "2026-05-03",
            label: "X",
        })
        expect(find(t.data(), "x")).toBe(DATA.bars[0])
    })

    it("重なりを禁じると、理由を伝えて元のままにする", () => {
        const onNotice = vi.fn()
        const t = setup({ allowOverlap: false, onNotice })
        drag(t.bar("y"), [200, 90], [320, 90])
        expect(t.onChange).not.toHaveBeenCalled()
        expect(onNotice).toHaveBeenCalledTimes(1)
        expect(screen.getByRole("status")).toHaveTextContent(/overlap/i)
    })

    it("指では、選んだバーだけが動く", () => {
        const t = setup()
        const touch = { pointerType: "touch" }
        drag(t.bar("x"), [60, 54], [120, 54], touch)
        expect(t.onChange).not.toHaveBeenCalled()
        click(t.bar("x"), [60, 54])
        drag(t.bar("x"), [60, 54], [120, 54], touch)
        expect(t.types()).toEqual(["bar.update"])
    })
})

describe("バーの作成と編集", () => {
    it("空きマスのドラッグで作る", async () => {
        const t = setup({ createId: () => "new" })
        drag(t.timeline(), [35, 126], [95, 126])
        const dialog = screen.getByRole("dialog")
        await t.user.type(within(dialog).getByLabelText("Label"), "Hello")
        await t.user.click(within(dialog).getByRole("button", { name: "Add" }))
        expect(find(t.data(), "new")).toMatchObject({
            taskId: "c",
            start: "2026-05-02",
            end: "2026-05-04",
            label: "Hello",
        })
        expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("編集画面を使わないときは、そのまま足す", () => {
        const t = setup({ components: { BarEditor: null } })
        drag(t.timeline(), [35, 126], [95, 126])
        expect(t.types()).toEqual(["bar.add"])
    })

    it("日付が逆なら保存しない", async () => {
        const t = setup()
        fireEvent.doubleClick(t.bar("x"))
        const dialog = screen.getByRole("dialog")
        fireEvent.change(within(dialog).getByLabelText("End"), { target: { value: "2026-04-01" } })
        await t.user.click(within(dialog).getByRole("button", { name: "Save" }))
        expect(within(dialog).getByRole("alert")).toBeInTheDocument()
        expect(t.onChange).not.toHaveBeenCalled()
    })

    it("変えずに保存しても、変更にならない", async () => {
        const t = setup()
        fireEvent.doubleClick(t.bar("x"))
        await t.user.click(screen.getByRole("button", { name: "Save" }))
        expect(t.onChange).not.toHaveBeenCalled()
    })

    it("閉じると図にフォーカスが戻り、キー操作を続けられる", async () => {
        const t = setup()
        fireEvent.doubleClick(t.bar("x"))
        await t.user.click(screen.getByRole("button", { name: "Cancel" }))
        expect(t.scroller()).toHaveFocus()
    })

    it("差し替えた編集画面が消した項目は、残らない", async () => {
        const t = setup({
            components: {
                BarEditor: ({ bar: { id, taskId, start, end }, onSave, onClose }) => (
                    <button
                        onClick={() => {
                            if (onSave({ id, taskId, start, end }) === null) onClose()
                        }}
                    >
                        clear
                    </button>
                ),
            },
        })
        fireEvent.doubleClick(t.bar("x"))
        await t.user.click(screen.getByText("clear"))
        expect(find(t.data(), "x")?.label).toBeUndefined()
    })
})

describe("矢印", () => {
    const dot = (el: Element, side: string) =>
        el.querySelector(`[data-vox-dot="${side}"]`) as Element

    it("点から引き、選んで消す", () => {
        const t = setup({ createId: () => "new" })
        drag(dot(t.bar("y"), "end"), [248, 90], [305, 90])
        expect(t.data().links?.[1]).toEqual({
            id: "new",
            from: "y",
            to: "z",
            type: "finish-to-start",
        })
        fireEvent.keyDown(t.scroller(), { key: "Delete" })
        expect(t.data().links).toHaveLength(1)
    })

    it("輪になる矢印は受け付けない", () => {
        const onNotice = vi.fn()
        const t = setup({ onNotice })
        drag(dot(t.bar("y"), "end"), [248, 90], [35, 54])
        expect(t.onChange).not.toHaveBeenCalled()
        expect(onNotice).toHaveBeenCalledTimes(1)
    })

    it("矢印モードでは、バーのどこからでも引ける", () => {
        const t = setup({ defaultMode: "link" })
        drag(t.bar("y"), [200, 90], [350, 90])
        expect(t.data().links?.[1]).toMatchObject({ from: "y", to: "z", type: "finish-to-start" })
    })
})

describe("行の操作", () => {
    it("足して、そのまま名前を付ける", async () => {
        const t = setup({ createId: () => "new" })
        await t.user.click(screen.getByRole("button", { name: "Add task" }))
        await t.user.keyboard("Delta{Enter}")
        expect(t.data().tasks.at(-1)).toMatchObject({ id: "new", name: "Delta" })
    })

    it("名前の変更は Esc でやめられる", async () => {
        const t = setup()
        await t.user.dblClick(within(t.row("a")).getByText("Alpha"))
        await t.user.keyboard("zzz{Escape}")
        expect(t.onChange).not.toHaveBeenCalled()
        expect(t.row("a")).toHaveTextContent("Alpha")
    })

    it("消す前に確認する", async () => {
        const t = setup()
        click(t.timeline(), [600, 18])
        fireEvent.keyDown(t.scroller(), { key: "Delete" })
        const dialog = screen.getByRole("dialog")
        expect(dialog).toHaveTextContent("Parent")
        await t.user.click(within(dialog).getByRole("button", { name: "Cancel" }))
        expect(t.onChange).not.toHaveBeenCalled()
        fireEvent.keyDown(t.scroller(), { key: "Delete" })
        await t.user.click(
            within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
        )
        await waitFor(() => expect(t.data().tasks).toHaveLength(1))
        expect(t.data()).toMatchObject({ bars: [], links: [] })
    })

    it("つまみで並べ替える", () => {
        const t = setup()
        const grip = t.row("c").querySelector("[data-vox-grip]") as Element
        drag(grip, [5, 126], [5, 38])
        expect(t.data().tasks.map((task) => task.id)).toEqual(["p", "c", "a", "b"])
        expect(t.data().tasks[1]?.parentId).toBe("p")
    })

    // jsdom は popover を開けず、メニューを隠れた要素とみなす。
    it("右クリックのメニューを差し替えられる", async () => {
        const onSelect = vi.fn()
        const t = setup({
            menuItems: (target, defaults) =>
                target.type === "task"
                    ? [...defaults, { id: "mine", label: "Mine", onSelect }]
                    : [],
        })
        fireEvent.contextMenu(t.row("a"), { clientX: 10, clientY: 10 })
        await t.user.click(screen.getByRole("menuitem", { name: "Mine", hidden: true }))
        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole("menu", { hidden: true })).toBeNull()
        fireEvent.contextMenu(t.bar("x"), { clientX: 60, clientY: 54 })
        expect(screen.queryByRole("menu", { hidden: true })).toBeNull()
    })
})

describe("キー操作", () => {
    const press = (t: ReturnType<typeof setup>, key: string, init = {}) =>
        fireEvent.keyDown(t.scroller(), { key, ...init })

    it("行とバーを移りながら動かす", () => {
        const t = setup()
        press(t, "ArrowDown")
        press(t, "ArrowDown")
        expect(t.row("a")).toHaveAttribute("aria-selected", "true")
        press(t, "ArrowRight")
        expect(t.bar("x")).toHaveAttribute("data-selected")
        press(t, "ArrowRight", { altKey: true })
        press(t, "ArrowRight", { altKey: true, shiftKey: true })
        expect(find(t.data(), "x")).toMatchObject({ start: "2026-05-03", end: "2026-05-06" })
        press(t, "z", { ctrlKey: true })
        press(t, "z", { ctrlKey: true })
        expect(t.data()).toBe(DATA)
    })

    it("コピーして、同じ行なら直後に貼る", () => {
        const t = setup({ createId: () => "new", defaultSelection: { type: "bar", id: "x" } })
        press(t, "c", { ctrlKey: true })
        press(t, "v", { ctrlKey: true })
        expect(find(t.data(), "new")).toMatchObject({ start: "2026-05-05", end: "2026-05-07" })
    })

    it("階層を変える", () => {
        const t = setup({ defaultSelection: { type: "task", id: "b" } })
        press(t, "ArrowRight", { altKey: true })
        expect(t.data().tasks[2]?.parentId).toBe("a")
        press(t, "ArrowLeft", { altKey: true })
        expect(t.data().tasks[2]?.parentId).toBe("p")
    })

    it("onKeyDown で止められる", () => {
        const t = setup({
            defaultSelection: { type: "bar", id: "x" },
            onKeyDown: (e) => e.preventDefault(),
        })
        press(t, "Delete")
        expect(t.onChange).not.toHaveBeenCalled()
    })
})

describe("行事", () => {
    it("足す・題名が空なら受け付けない", async () => {
        const t = setup()
        await t.user.click(screen.getByText("Party"))
        const dialog = screen.getByRole("dialog")
        await t.user.clear(within(dialog).getByLabelText("Title"))
        await t.user.click(within(dialog).getByRole("button", { name: "Save" }))
        expect(within(dialog).getByRole("alert")).toBeInTheDocument()
        await t.user.type(within(dialog).getByLabelText("Title"), "Fest{Enter}")
        expect(t.data().events?.[0]?.title).toBe("Fest")
    })
})

describe("ホストからの制御", () => {
    it("readOnly では何も変えられない", () => {
        const t = setup({ readOnly: true })
        drag(t.bar("x"), [60, 54], [120, 54])
        drag(t.timeline(), [35, 126], [95, 126])
        fireEvent.doubleClick(t.bar("x"))
        fireEvent.keyDown(t.scroller(), { key: "Delete" })
        expect(screen.queryByRole("dialog")).toBeNull()
        expect(screen.queryByRole("button", { name: "Add task" })).toBeNull()
        expect(t.onChange).not.toHaveBeenCalled()
    })

    it("行ごとの readOnly は、その行だけに効く", () => {
        const tasks = DATA.tasks.map((task) =>
            task.id === "a" ? { ...task, readOnly: true } : task,
        )
        const t = setup({}, { ...DATA, tasks })
        drag(t.bar("x"), [60, 54], [120, 54])
        expect(t.onChange).not.toHaveBeenCalled()
        drag(t.bar("z"), [330, 90], [360, 90])
        expect(t.types()).toEqual(["bar.update"])
    })

    it("onBeforeChange で取り消し・差し替えができる", () => {
        const cancel = setup({ onBeforeChange: () => false })
        drag(cancel.bar("x"), [60, 54], [120, 54])
        expect(cancel.onChange).not.toHaveBeenCalled()
        cancel.unmount()
        const replace = setup({ onBeforeChange: (next) => ({ ...next, links: [] }) })
        drag(replace.bar("x"), [60, 54], [120, 54])
        expect(replace.data().links).toEqual([])
    })

    it("onChange を反映しなければ、画面は変わらない", () => {
        const onChange = vi.fn()
        const { container } = render(
            <VoxGantt
                data={DATA}
                onChange={onChange}
                startDate="2026-05-01"
                endDate="2026-05-31"
            />,
        )
        const bar = container.querySelector('[data-vox-bar="x"]') as HTMLElement
        drag(bar, [60, 54], [120, 54])
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(bar).toHaveStyle({ left: "30px" })
    })

    it("data を渡さなければ、自分で状態を持つ", () => {
        const { container } = render(
            <VoxGantt defaultData={DATA} startDate="2026-05-01" endDate="2026-05-31" />,
        )
        const bar = container.querySelector('[data-vox-bar="x"]') as HTMLElement
        drag(bar, [60, 54], [120, 54])
        expect(bar).toHaveStyle({ left: "90px" })
    })

    it("外でデータが変わったら、古い履歴は使わない", () => {
        const ref = createRef<VoxGanttHandle>()
        const onChange = vi.fn()
        const props = { ref, onChange, startDate: "2026-05-01", endDate: "2026-05-31" }
        const { container, rerender } = render(<VoxGantt {...props} data={DATA} />)
        drag(container.querySelector('[data-vox-bar="x"]') as Element, [60, 54], [120, 54])
        rerender(<VoxGantt {...props} data={onChange.mock.calls[0]?.[0] as GanttData} />)
        expect(screen.getByRole("button", { name: /Undo/ })).toBeEnabled()
        rerender(<VoxGantt {...props} data={{ tasks: [], bars: [] }} />)
        expect(screen.getByRole("button", { name: /Undo/ })).toBeDisabled()
    })

    it("features で操作ごとに止められる", () => {
        const t = setup({ features: { barMove: false, undo: false, eventEdit: false } })
        drag(t.bar("x"), [60, 54], [120, 54])
        expect(t.onChange).not.toHaveBeenCalled()
        expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull()
    })
})
