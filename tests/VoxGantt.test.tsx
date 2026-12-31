import { act, StrictMode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { VoxGantt, type GanttChange, type GanttData, type VoxGanttProps } from "../src"
import {
    click,
    COLUMN,
    DATA,
    doubleClick,
    drag,
    fire,
    mount,
    pointer,
    press,
    renderGantt,
    rightClick,
    ROW,
    settle,
    type,
} from "./helpers"

const bar = (id: string) => `[data-vox-bar="${id}"]`
const row = (id: string) => `[data-vox-task="${id}"]`
const names = (data: GanttData) => data.tasks.map(({ name }) => name)
/** 日程の中で、その行の真ん中の高さ。 */
const middle = (index: number) => index * ROW + ROW / 2

describe("表示", () => {
    it("行・バー・矢印・イベントを出す", () => {
        const { $, $$ } = renderGantt()
        expect($$(".vox-gantt-row")).toHaveLength(4)
        expect($$(".vox-gantt-bar")).toHaveLength(3)
        expect($$("[data-vox-link]")).toHaveLength(1)
        expect($("[data-vox-event]").textContent).toBe("レビュー")
        expect($(bar("b1")).textContent).toBe("5/1 – 5/5")
        expect($(bar("b1")).style.left).toBe("0px")
        expect($(bar("b1")).style.width).toBe(`${COLUMN * 5}px`)
    })
    it("データが無くても、日付が読めなくても落ちない", () => {
        const { container } = mount(<VoxGantt locale="ja" />)
        expect(container.textContent).toContain("作業項目がありません")
        const bars = [{ id: "x", taskId: "plan", start: "???", end: "2026-05-01" }]
        expect(renderGantt({ data: { ...DATA, bars } }).$$(".vox-gantt-bar")).toHaveLength(0)
    })
    it("言語と文言を変えられる", () => {
        const { $, rerender } = renderGantt({ locale: "en" })
        expect($(".vox-gantt-head-cell").textContent).toBe("Task")
        rerender({ locale: "en", labels: { columnName: "Item" } })
        expect($(".vox-gantt-head-cell").textContent).toBe("Item")
    })
    it("重なるバーのある行だけが高くなる", () => {
        const extra = { id: "b4", taskId: "spec", start: "2026-05-08", end: "2026-05-12" }
        const { $ } = renderGantt({ data: { ...DATA, bars: [...DATA.bars, extra] } })
        expect($(row("spec")).style.height).toBe("52px")
        expect($(row("research")).style.height).toBe("36px")
        expect($(row("build")).style.top).toBe(`${ROW * 2 + 52}px`)
    })
    it("たたむと子が隠れ、開くと戻る", () => {
        const onCollapsedChange = vi.fn()
        const { $$, button } = renderGantt({ onCollapsedChange })
        click(button("たたむ"))
        expect($$(".vox-gantt-row")).toHaveLength(2)
        expect(onCollapsedChange).toHaveBeenLastCalledWith(["plan"])
        click(button("開く"))
        expect($$(".vox-gantt-row")).toHaveLength(4)
    })
    it("目盛りとバーの表示を切り替える", () => {
        const { $, $$, button } = renderGantt()
        click(button("月"))
        expect($(".vox-gantt-days").dataset.scale).toBe("month")
        expect($$(".vox-gantt-day")).toHaveLength(8)
        click(button("バー"))
        expect($$(".vox-gantt-bar")).toHaveLength(0)
        expect($$("[data-vox-link]")).toHaveLength(0)
    })
    it("ツールバーの項目を選べる", () => {
        const { $$, rerender } = renderGantt({ toolbar: ["today", "scale"] })
        const items = () => $$(".vox-gantt-toolbar-item").map((el) => el.dataset.item)
        expect(items()).toEqual(["today", "scale"])
        rerender({ toolbar: false })
        expect(items()).toEqual([])
    })
    it("列とバーの中身を差し替えられる", () => {
        const { $, $$ } = renderGantt({
            columns: ["name", { id: "owner", header: "担当", render: ({ task }) => `@${task.id}` }],
            components: { BarContent: ({ bar }) => <b>{bar.id}</b> },
        })
        expect($$(".vox-gantt-head-cell")[1]?.textContent).toBe("担当")
        expect($(`${row("spec")} [data-vox-column="owner"]`).textContent).toBe("@spec")
        expect($(`${bar("b1")} b`).textContent).toBe("b1")
    })
    it("行ごとの休み・目安の枠・子孫の期間を描く", () => {
        const { $, $$ } = renderGantt({
            guides: [{ taskId: "build", start: "2026-05-11", end: "2026-05-12", label: "見積" }],
            isTaskDayOff: (date, task) => task.id === "build" && date === "2026-05-13",
        })
        expect($$(".vox-gantt-task-day-off")).toHaveLength(1)
        expect($(".vox-gantt-guide").textContent).toBe("見積")
        expect($(".vox-gantt-summary").style.width).toBe(`${COLUMN * 10}px`)
    })
    it("サーバー側で描画でき、StrictMode でも動く", () => {
        expect(renderToString(<VoxGantt data={DATA} />)).toContain("vox-gantt-bar")
        const { container } = mount(
            <StrictMode>
                <VoxGantt defaultData={DATA} />
            </StrictMode>,
        )
        expect(container.querySelectorAll(".vox-gantt-bar")).toHaveLength(3)
    })
    it("行が多くても、見える分だけ描く", () => {
        const tasks = Array.from({ length: 5000 }, (_, i) => ({ id: `${i}`, name: `${i}` }))
        const { $$ } = renderGantt({ data: { tasks, bars: [] } })
        expect($$(".vox-gantt-row").length).toBeLessThan(60)
    })
})

describe("バーのドラッグ", () => {
    it("動かし、元に戻し、やり直す", () => {
        const onChange = vi.fn()
        const { $, bar: find, button } = renderGantt({ onChange })
        drag($(bar("b1")), [10, middle(1)], [10 + COLUMN * 2, middle(1)])
        expect(find("b1")).toMatchObject({ start: "2026-05-03", end: "2026-05-07" })
        const change = onChange.mock.calls[0]?.[1] as GanttChange
        expect(change).toMatchObject({ type: "bar.update", id: "b1" })
        expect(change.diff.bars.updated).toEqual([find("b1")])
        click(button("元に戻す"))
        expect(find("b1")?.start).toBe("2026-05-01")
        click(button("やり直す"))
        expect(find("b1")?.start).toBe("2026-05-03")
    })
    it("両端で伸縮する", () => {
        const { $, bar: find } = renderGantt()
        drag($(`${bar("b2")} [data-vox-edge="end"]`), [280, middle(2)], [280 + COLUMN, middle(2)])
        expect(find("b2")).toMatchObject({ start: "2026-05-06", end: "2026-05-11" })
        drag($(`${bar("b2")} [data-vox-edge="start"]`), [140, middle(2)], [900, middle(2)])
        expect(find("b2")).toMatchObject({ start: "2026-05-11", end: "2026-05-11" })
    })
    it("少しの動きはクリックになり、Esc で取り消せる", () => {
        const onBarClick = vi.fn()
        const { $, $$, data } = renderGantt({ onBarClick })
        drag($(bar("b1")), [10, middle(1)], [12, middle(1)])
        expect(onBarClick).toHaveBeenCalledWith(DATA.bars[0])
        expect($(bar("b1")).dataset.selected).toBe("true")

        drag($(bar("b1")), [10, middle(1)], [100, middle(1)], { release: false })
        expect($$("[data-ghost]")).toHaveLength(1)
        press(document.body, "Escape")
        fire(window, pointer("pointerup", 100, middle(1)))
        expect($$("[data-ghost]")).toHaveLength(0)
        expect(data()).toBe(DATA)
    })
    it("別の行へは、許可したときだけ移る", () => {
        const { $, bar: find, rerender } = renderGantt()
        drag($(bar("b1")), [10, middle(1)], [10, middle(3)])
        expect(find("b1")?.taskId).toBe("research")
        rerender({ features: { barMoveRow: true } })
        drag($(bar("b1")), [10, middle(1)], [10, middle(3)])
        expect(find("b1")).toMatchObject({ taskId: "build", start: "2026-05-01" })
    })
    it("Ctrl+ドラッグでコピーする", () => {
        const { $, data } = renderGantt({ createId: () => "copy" })
        drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(3)], { ctrlKey: true })
        expect(data().bars).toHaveLength(4)
        expect(data().bars[3]).toEqual({
            id: "copy",
            taskId: "build",
            start: "2026-05-02",
            end: "2026-05-06",
        })
    })
    it("重なりを禁じると、理由を伝えて元のままにする", () => {
        const onNotice = vi.fn()
        const extra = { id: "b4", taskId: "build", start: "2026-05-25", end: "2026-05-26" }
        const { $, bar: find } = renderGantt({
            data: { ...DATA, bars: [...DATA.bars, extra] },
            allowOverlap: false,
            onNotice,
        })
        drag($(bar("b4")), [680, middle(3)], [680 - COLUMN * 10, middle(3)], { release: false })
        expect($("[data-ghost]").dataset.ghost).toBe("blocked")
        fire(window, pointer("pointerup", 0, 0))
        expect(find("b4")).toEqual(extra)
        expect(onNotice).toHaveBeenCalledWith("同じ行の別のバーと期間が重なっています。")
        expect($(".vox-gantt-status").textContent).toContain("重なっています")
    })
    it("指では、選んだバーだけが動く", () => {
        const { $, bar: find } = renderGantt()
        const touch = { pointerType: "touch" }
        const move = () => drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)], touch)
        move()
        expect(find("b1")?.start).toBe("2026-05-01")
        click($(bar("b1")), 10, middle(1))
        move()
        expect(find("b1")?.start).toBe("2026-05-02")
    })
    it("終了日を省いたバーは、動かしても省いたままにする", () => {
        const bars = [{ id: "one", taskId: "build", start: "2026-05-01" }]
        const { $, bar: find } = renderGantt({ data: { ...DATA, bars } })
        drag($(bar("one")), [10, middle(3)], [10 + COLUMN, middle(3)])
        expect(find("one")).toEqual({ id: "one", taskId: "build", start: "2026-05-02" })
    })
})

describe("バーの作成と編集", () => {
    it("空きマスのドラッグで作り、保存するまで足さない", () => {
        const { $, container, data, button } = renderGantt()
        drag($(".vox-gantt-timeline"), [COLUMN * 20, middle(0)], [COLUMN * 22 + 5, middle(0)])
        expect(data()).toBe(DATA)
        const inputs = [...container.querySelectorAll<HTMLInputElement>("dialog input")]
        expect(inputs[0]?.value).toBe("2026-05-21")
        expect(inputs[1]?.value).toBe("2026-05-23")
        const label = inputs.find((input) => input.type === "text")
        if (label) type(label, "新しい仕事")
        click(button("追加", $("dialog")))
        expect(data().bars.at(-1)).toMatchObject({ taskId: "plan", label: "新しい仕事" })
        expect(container.querySelector("dialog")).toBeNull()
        expect(document.activeElement).toBe($(".vox-gantt-scroller"))
    })
    it("編集画面を使わないときは、そのまま足す", () => {
        const { $, data } = renderGantt({ components: { BarEditor: null } })
        doubleClick($(".vox-gantt-timeline"), COLUMN * 3 + 1, middle(0))
        expect(data().bars.at(-1)).toMatchObject({ taskId: "plan", start: "2026-05-04" })
    })
    it("日付が逆なら保存せず、変えずに保存しても変更にならない", () => {
        const onChange = vi.fn()
        const { $, $$, button, container } = renderGantt({ onChange })
        doubleClick($(bar("b1")), 10, middle(1))
        click(button("保存"))
        expect(container.querySelector("dialog")).toBeNull()
        expect(onChange).not.toHaveBeenCalled()

        doubleClick($(bar("b1")), 10, middle(1))
        type($$("dialog input")[1] as HTMLInputElement, "2026-04-01")
        click(button("保存"))
        expect($("[role=alert]").textContent).toBe("終了日は開始日以降にしてください。")
        expect(onChange).not.toHaveBeenCalled()
    })
    it("開始日を終了日より後にすると、日数を保って終了日もずれる", () => {
        const { $, $$, button, bar: find } = renderGantt()
        doubleClick($(bar("b1")), 10, middle(1))
        const [start, end] = $$("dialog input") as HTMLInputElement[]
        if (!start || !end) throw new Error()
        // 「12 月」を打つ途中で「1 月」を通っても、長さは変わらない
        type(start, "2026-01-01")
        expect(end.value).toBe("2026-05-05")
        type(start, "2026-12-01")
        expect(end.value).toBe("2026-12-05")
        type(end, "2026-12-02")
        type(start, "2026-12-10")
        expect(end.value).toBe("2026-12-11")
        type(end, "")
        type(start, "2026-12-20")
        expect(end.value).toBe("")
        type(end, "2026-12-21")
        click(button("保存"))
        expect(find("b1")).toMatchObject({ start: "2026-12-20", end: "2026-12-21" })
    })
    it("編集画面から消す。確認でやめると、編集に戻る", async () => {
        const { $, $$, button, bar: find } = renderGantt({ confirmDelete: "always" })
        doubleClick($(bar("b1")), 10, middle(1))
        click(button("削除", $("dialog")))
        const confirm = () => $$("dialog")[1] as HTMLElement
        click(button("キャンセル", confirm()))
        await settle()
        expect($$("dialog")).toHaveLength(1)
        click(button("削除", $("dialog")))
        click($(".vox-gantt-dialog [type=submit].vox-gantt-button--danger"))
        await settle()
        expect(find("b1")).toBeUndefined()
        expect($$("dialog")).toHaveLength(0)
    })
    it("編集画面を差し替えられる", () => {
        const {
            $,
            bar: find,
            button,
        } = renderGantt({
            components: {
                BarEditor: ({ bar, onSave, onClose }) => (
                    <button
                        onClick={() => {
                            onSave({ ...bar, note: "独自" })
                            onClose()
                        }}
                    >
                        独自の保存
                    </button>
                ),
            },
        })
        doubleClick($(bar("b1")), 10, middle(1))
        click(button("独自の保存"))
        expect(find("b1")?.note).toBe("独自")
    })
})

describe("矢印", () => {
    const dot = (id: string) => `${bar(id)} [data-vox-dot="end"]`

    it("点から引き、選んで消す", async () => {
        const { $, data, button } = renderGantt()
        drag($(dot("b2")), [280, middle(2)], [COLUMN * 10 + 10, middle(3)])
        expect(data().links?.[1]).toMatchObject({ from: "b2", to: "b3", type: "FS" })
        click($('[data-vox-link="l1"]'))
        expect($('[data-vox-link="l1"]').dataset.selected).toBe("true")
        click(button("削除"))
        await settle()
        expect(data().links).toHaveLength(1)
    })
    it("相手の右半分へ落とすと、終わりにつながる", () => {
        const { $, data } = renderGantt()
        drag($(dot("b2")), [280, middle(2)], [COLUMN * 19, middle(3)])
        expect(data().links?.[1]?.type).toBe("FF")
    })
    it("輪になる矢印と、同じ矢印は受け付けない", () => {
        const onNotice = vi.fn()
        const { $, data } = renderGantt({ onNotice })
        drag($(dot("b2")), [280, middle(2)], [10, middle(1)])
        expect(onNotice).toHaveBeenLastCalledWith("矢印が循環するため、つなげません。")
        drag($(dot("b1")), [140, middle(1)], [COLUMN * 5 + 5, middle(2)])
        expect(onNotice).toHaveBeenLastCalledWith("すでに矢印でつながっています。")
        expect(data()).toBe(DATA)
    })
    it("矢印モードでは、バーのどこからでも引ける", () => {
        const { $, data } = renderGantt({ defaultMode: "link" })
        drag($(bar("b2")), [200, middle(2)], [COLUMN * 19, middle(3)])
        expect(data().links?.[1]).toMatchObject({ from: "b2", to: "b3", type: "FS" })
    })
})

describe("コピーモード", () => {
    it("元を選び、空きマスのダブルクリックで続けて貼る", () => {
        const { $, $$, data } = renderGantt({ defaultMode: "copy" })
        click($(bar("b1")), 10, middle(1))
        const surface = $(".vox-gantt-timeline")
        fire(surface, pointer("pointermove", COLUMN * 25, middle(3)))
        expect($$("[data-ghost]")).toHaveLength(1)
        doubleClick(surface, COLUMN * 25 + 1, middle(3))
        doubleClick(surface, COLUMN * 25 + 1, middle(0))
        expect(data().bars.slice(3)).toMatchObject([
            { taskId: "build", start: "2026-05-26", end: "2026-05-30" },
            { taskId: "plan", start: "2026-05-26", end: "2026-05-30" },
        ])
    })
})

describe("行の操作", () => {
    it("足して、そのまま名前を付ける", () => {
        const { $, data, button } = renderGantt()
        click(button("項目を追加"))
        const input = $<HTMLInputElement>(".vox-gantt-inline-input")
        expect(document.activeElement).toBe(input)
        type(input, "公開")
        press(input, "Enter")
        expect(names(data())).toEqual(["企画", "調査", "仕様", "開発", "公開"])
        expect(document.activeElement).toBe($(".vox-gantt-scroller"))
    })
    it("名前は、Esc でやめ、空なら受け付けず、欄の外で確定する", () => {
        const { $, $$, data } = renderGantt()
        const open = () => {
            doubleClick($(`${row("spec")} .vox-gantt-cell-text`))
            return $<HTMLInputElement>(".vox-gantt-inline-input")
        }
        const first = open()
        type(first, "別名")
        press(first, "Escape")
        expect(data()).toBe(DATA)

        const second = open()
        type(second, " ")
        press(second, "Enter")
        expect(second.getAttribute("aria-invalid")).toBe("true")
        type(second, "仕様書")
        act(() => second.blur())
        expect(data().tasks[2]?.name).toBe("仕様書")
        expect($$(".vox-gantt-inline-input")).toHaveLength(0)
    })
    it("「+」は、押したすき間に足す。開いた親のすぐ下なら最初の子になる", () => {
        const { $, data } = renderGantt()
        const insert = (id: string) => {
            click($(`${row(id)} .vox-gantt-insert`))
            press($(".vox-gantt-inline-input"), "Enter")
        }
        insert("plan")
        expect(names(data())).toEqual(["企画", "新しい項目", "調査", "仕様", "開発"])
        expect(data().tasks[1]?.parentId).toBe("plan")
        insert("build")
        expect(data().tasks.at(-1)).not.toHaveProperty("parentId")
    })
    it("足してすぐ Esc を押すと、足す前に戻る", () => {
        const onChange = vi.fn()
        const { $, data, button } = renderGantt({ onChange })
        click($(`${row("spec")} .vox-gantt-cell-text`))
        click(button("項目を追加"))
        press($(".vox-gantt-inline-input"), "Escape")
        expect(data()).toBe(DATA)
        expect(onChange.mock.calls.map(([, change]) => change.type)).toEqual([
            "task.add",
            "task.delete",
        ])
        expect($(row("spec")).getAttribute("aria-selected")).toBe("true")
        for (const name of ["元に戻す", "やり直す"]) {
            expect((button(name) as HTMLButtonElement).disabled).toBe(true)
        }
    })
    it("足して名前を付けるまでを、1 回で元に戻せる", () => {
        const { $, data, button } = renderGantt()
        click(button("項目を追加"))
        type($<HTMLInputElement>(".vox-gantt-inline-input"), "公開")
        press($(".vox-gantt-inline-input"), "Enter")
        click(button("元に戻す"))
        expect(data()).toBe(DATA)
        click(button("やり直す"))
        expect(names(data()).at(-1)).toBe("公開")
    })
    it("Shift+Enter で、名前を決めながら続けて足す", () => {
        const { $, data, key } = renderGantt()
        click($(`${row("research")} .vox-gantt-cell-text`))
        key("Enter", { shiftKey: true })
        const enter = (text: string, shiftKey: boolean) => {
            const input = $<HTMLInputElement>(".vox-gantt-inline-input")
            type(input, text)
            const init = { key: "Enter", shiftKey, bubbles: true, cancelable: true }
            fire(input, new KeyboardEvent("keydown", init))
        }
        enter("聞き取り", true)
        enter("まとめ", false)
        expect(names(data())).toEqual(["企画", "調査", "聞き取り", "まとめ", "仕様", "開発"])
        expect(data().tasks[3]?.parentId).toBe("plan")
        expect(document.activeElement).toBe($(".vox-gantt-scroller"))
    })
    it("空の名前のまま欄の外を押すと、元に戻し、理由を伝える", () => {
        const { $, data } = renderGantt()
        doubleClick($(`${row("spec")} .vox-gantt-cell-text`))
        const input = $<HTMLInputElement>(".vox-gantt-inline-input")
        type(input, "")
        act(() => input.blur())
        // 欄の外を押したときは、続けてその場所の選択が起きる
        click($(`${row("build")} .vox-gantt-cell-text`))
        expect(data()).toBe(DATA)
        expect($(".vox-gantt-status").textContent).toBe("入力してください。")
        click($(`${row("plan")} .vox-gantt-cell-text`))
        expect($(".vox-gantt-status").textContent).toBe("企画")
    })
    it("入力中に遠くへスクロールしても、書きかけの文字を失わない", () => {
        const tasks = Array.from({ length: 1000 }, (_, i) => ({ id: `${i}`, name: `${i}` }))
        const { $, $$ } = renderGantt({ data: { tasks, bars: [] } })
        doubleClick($(`${row("3")} .vox-gantt-cell-text`))
        const input = $<HTMLInputElement>(".vox-gantt-inline-input")
        type(input, "書きかけ")
        const scroller = $(".vox-gantt-scroller")
        const scrollTo = (top: number) => {
            Object.defineProperty(scroller, "scrollTop", { value: top, configurable: true })
            fire(scroller, new Event("scroll"))
        }
        scrollTo(20_000)
        expect($$(row("4"))).toHaveLength(0)
        expect($$(row("555"))).toHaveLength(1)
        scrollTo(0)
        expect($(".vox-gantt-inline-input")).toBe(input)
        expect(input.value).toBe("書きかけ")
        expect(document.activeElement).toBe(input)
    })
    it("独自の列も編集できる", () => {
        const { $, data } = renderGantt({
            columns: [
                "name",
                {
                    id: "people",
                    value: ({ task }) => task.data?.people,
                    parse: (text, { task }) =>
                        /^\d+$/.test(text)
                            ? { data: { ...task.data, people: Number(text) } }
                            : "数字を入れてください",
                },
            ],
        })
        doubleClick($(`${row("spec")} [data-vox-column="people"]`))
        const input = $<HTMLInputElement>(".vox-gantt-inline-input")
        type(input, "x")
        press(input, "Enter")
        expect($(".vox-gantt-status").textContent).toBe("数字を入れてください")
        type(input, "3")
        press(input, "Enter")
        expect(data().tasks[2]?.data).toEqual({ people: 3 })
    })
    it("消す前に確認し、子とバーと矢印ごと消す", async () => {
        const { $, $$, data, key, button } = renderGantt({ defaultSelection: null })
        click($(`${row("plan")} .vox-gantt-cell-text`))
        key("Delete")
        expect($("dialog").textContent).toContain("「企画」")
        click(button("キャンセル"))
        await settle()
        expect(data()).toBe(DATA)
        key("Delete")
        click(button("削除", $("dialog .vox-gantt-dialog-footer")))
        await settle()
        expect(names(data())).toEqual(["開発"])
        expect(data().links).toEqual([])
        expect($$("dialog")).toHaveLength(0)
        expect($(row("build")).getAttribute("aria-selected")).toBe("true")
    })
    it("つまみで並べ替え、親子にもできる", () => {
        const { $, data } = renderGantt()
        const grip = (id: string) => $(`${row(id)} [data-vox-grip]`)
        drag(grip("spec"), [5, middle(2)], [5, ROW + 2])
        expect(names(data())).toEqual(["企画", "仕様", "調査", "開発"])
        drag(grip("build"), [5, middle(3)], [5, middle(0)])
        expect(data().tasks.at(-1)).toMatchObject({ id: "build", parentId: "plan" })
    })
    it("canMoveTask で、移せる親を決められる", () => {
        const { $, data } = renderGantt({
            canMoveTask: (task, parent) => (task.parentId ?? null) === (parent?.id ?? null),
        })
        drag($(`${row("build")} [data-vox-grip]`), [5, middle(3)], [5, middle(1) - 5])
        expect(names(data())).toEqual(["開発", "企画", "調査", "仕様"])
        expect(data().tasks.every((task, i) => i < 2 || task.parentId === "plan")).toBe(true)
    })
    it("メニューから子を足し、複製する", () => {
        const { $, data, button } = renderGantt()
        rightClick($(`${row("build")} .vox-gantt-cell-text`))
        click(button("子の項目を追加", $("[role=menu]")))
        expect(data().tasks.at(-1)?.parentId).toBe("build")
        press($(".vox-gantt-inline-input"), "Enter")
        rightClick($(`${row("plan")} .vox-gantt-cell-text`))
        click(button("複製", $("[role=menu]")))
        expect(data().tasks).toHaveLength(8)
        expect(data().tasks[3]?.name).toBe("企画 のコピー")
    })
    it("メニューの項目を差し替えられる", () => {
        const onSelect = vi.fn()
        const { $, $$, button } = renderGantt({
            menuItems: (target, defaults) =>
                target.type === "cell"
                    ? [{ id: "own", label: `${target.date} の処理`, onSelect }]
                    : defaults.filter(({ id }) => id !== "delete"),
        })
        rightClick($(row("build")))
        expect($$("[role=menuitem]").some((el) => el.textContent?.includes("削除"))).toBe(false)
        press($("[role=menu]"), "Escape")
        rightClick($(".vox-gantt-timeline"), COLUMN * 2, middle(3))
        click(button("2026-05-03 の処理"))
        expect(onSelect).toHaveBeenCalledOnce()
        expect($$("[role=menu]")).toHaveLength(0)
    })
})

describe("キー操作", () => {
    it("行とバーを移りながら動かす", () => {
        const { $, key, bar: find } = renderGantt()
        key("ArrowDown")
        key("ArrowDown")
        key("ArrowRight")
        expect($(bar("b1")).dataset.selected).toBe("true")
        key("ArrowRight", { altKey: true })
        expect(find("b1")).toMatchObject({ start: "2026-05-02", end: "2026-05-06" })
        key("ArrowLeft", { altKey: true, shiftKey: true })
        expect(find("b1")).toMatchObject({ start: "2026-05-02", end: "2026-05-05" })
        key("z", { ctrlKey: true })
        key("z", { ctrlKey: true })
        expect(find("b1")).toMatchObject({ start: "2026-05-01", end: "2026-05-05" })
        key("Enter")
        expect($("dialog")).toBeTruthy()
    })
    it("コピーして、同じ行なら直後に、別の行なら同じ日に貼る", () => {
        const { $, key, data } = renderGantt()
        click($(bar("b1")), 10, middle(1))
        key("c", { ctrlKey: true })
        key("v", { ctrlKey: true })
        expect(data().bars[3]).toMatchObject({ start: "2026-05-06", end: "2026-05-10" })
        key("End")
        key("v", { ctrlKey: true })
        expect(data().bars[4]).toMatchObject({ taskId: "build", start: "2026-05-01" })
    })
    it("階層と順番を変える", () => {
        const { key, data } = renderGantt()
        key("End")
        key("ArrowRight", { altKey: true })
        expect(data().tasks[3]).toMatchObject({ id: "build", parentId: "plan" })
        key("ArrowUp", { altKey: true })
        expect(names(data())).toEqual(["企画", "調査", "開発", "仕様"])
        key("ArrowLeft", { altKey: true })
        expect(data().tasks[3]).toEqual({ id: "build", name: "開発" })
    })
    it("ツールバーを押した後も、キーで続けられる", () => {
        const { $, button, bar: find } = renderGantt()
        const scroller = $(".vox-gantt-scroller")
        drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)])
        const undo = button("元に戻す")
        fire(undo, new MouseEvent("mousedown", { bubbles: true, cancelable: true }))
        expect(document.activeElement).toBe(scroller)

        // Tab で移って押したときも、「元に戻す」と「やり直す」のキーは効く
        act(() => button("矢印").focus())
        const key = (name: string) =>
            fire(
                document.activeElement as Element,
                new KeyboardEvent("keydown", { key: name, ctrlKey: true, bubbles: true }),
            )
        key("z")
        expect(find("b1")?.start).toBe("2026-05-01")
        key("y")
        expect(find("b1")?.start).toBe("2026-05-02")

        // 押したボタンが無効になったら、図へ移る
        act(() => undo.focus())
        click(undo)
        expect(undo.disabled).toBe(true)
        expect(document.activeElement).toBe(scroller)
    })
    it("画面の外にあるものを選んでいても、メニューはその場所に出す", () => {
        const { $, key } = renderGantt({ defaultSelection: { type: "bar", id: "b3" } })
        const scroller = $(".vox-gantt-scroller")
        scroller.getBoundingClientRect = () => new DOMRect(0, 0, 900, 400)
        Object.defineProperty(scroller, "clientWidth", { value: 900 })
        Object.defineProperty(scroller, "clientHeight", { value: 400 })
        key("F10", { shiftKey: true })
        expect($("[role=menu]").textContent).toContain("編集")
        // 表の幅 344 と 5/11 の列（10 列目）から、スクロールした分を引いた位置
        const x = 344 + COLUMN * 10 - scroller.scrollLeft
        expect($("[role=menu]").style.left).toBe(`${x + 24}px`)
        expect($("[role=menu]").style.top).toBe(`${ROW * 3 + 28}px`)
    })
    it("onKeyDown で既定の動作を止められる", () => {
        const { key, $$ } = renderGantt({ onKeyDown: (e) => e.preventDefault() })
        key("ArrowDown")
        expect($$("[aria-selected=true]")).toHaveLength(0)
    })
})

describe("狭い表と、読み上げのための印", () => {
    it("境目では、選ばれた文字のドラッグを始めさせない", () => {
        const { $ } = renderGantt()
        const event = new Event("dragstart", { bubbles: true, cancelable: true })
        $(".vox-gantt-splitter").dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
    })
    it("途中で切れる列は、丸ごと隠す", () => {
        const { $$, rerender } = renderGantt({ tableWidth: 344 })
        const ids = () => $$(".vox-gantt-head-cell").map((el) => el.dataset.voxColumn)
        expect(ids()).toEqual(["name", "start", "end"])
        rerender({ tableWidth: 264 })
        expect(ids()).toEqual(["name", "start", "end"])
        rerender({ tableWidth: 263 })
        expect(ids()).toEqual(["name", "start"])
        rerender({ tableWidth: 344, columns: ["name", "start", "end", "duration", "progress"] })
        expect(ids()).toEqual(["name", "start", "end", "duration"])
    })
    it("見出しと行を結び付け、年は吹き出しで示す", () => {
        const { $ } = renderGantt()
        const head = $("[role=row][aria-rowindex='1']")
        expect($("[role=treegrid] > :first-child").getAttribute("aria-owns")).toBe(head.id)
        expect(head.querySelectorAll("[role=columnheader]")).toHaveLength(3)
        expect($(row("plan")).getAttribute("aria-rowindex")).toBe("2")
        const start = $(`${row("build")} [data-vox-column="start"] .vox-gantt-cell-text`)
        expect(start.textContent).toBe("5/11")
        expect(start.title).toContain("2026年")
    })
    it("色を名前で伝える", () => {
        const { $, $$ } = renderGantt({ colors: ["#2f6fde", "#123456"] })
        doubleClick($(bar("b1")), 10, middle(1))
        const names = $$(".vox-gantt-color").map((el) => el.getAttribute("aria-label"))
        expect(names).toEqual(["既定の色", "青", "#123456"])
    })
})

describe("お知らせと印", () => {
    it("理由は 1 回だけ伝える", () => {
        const onNotice = vi.fn()
        const { $ } = renderGantt({ onBeforeChange: () => "締め切り後です", onNotice })
        drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)])
        expect(onNotice).toHaveBeenCalledOnce()
        doubleClick($(`${row("spec")} .vox-gantt-cell-text`))
        type($<HTMLInputElement>(".vox-gantt-inline-input"), "別名")
        press($(".vox-gantt-inline-input"), "Enter")
        expect(onNotice).toHaveBeenCalledTimes(2)
    })
    it("変えられないバーや行を引くと、理由を伝える", () => {
        const onNotice = vi.fn()
        const tasks = DATA.tasks.map((t) => (t.id === "research" ? { ...t, readOnly: true } : t))
        const { $, rerender } = renderGantt({ data: { ...DATA, tasks }, onNotice })
        drag($(bar("b1")), [10, middle(1)], [100, middle(1)])
        drag($(".vox-gantt-timeline"), [600, middle(1)], [700, middle(1)])
        expect(onNotice.mock.calls).toEqual([
            ["編集できない項目です。"],
            ["編集できない項目です。"],
        ])
        rerender({ readOnly: true, onNotice })
        drag($(bar("b1")), [10, middle(1)], [100, middle(1)])
        expect(onNotice).toHaveBeenCalledTimes(2)
    })
    it("バーを隠している間は足せず、理由を伝える", () => {
        const { $, $$, data } = renderGantt({ defaultShowBars: false })
        const surface = $(".vox-gantt-timeline")
        drag(surface, [600, middle(0)], [700, middle(0)])
        expect($(".vox-gantt-status").textContent).toContain("バーを隠している")
        doubleClick(surface, 600, middle(0))
        rightClick(surface, 600, middle(0))
        expect($$("dialog, [role=menu]")).toHaveLength(0)
        expect(data()).toBe(DATA)
    })
    it("期間の外の「今日」とイベントは、見えないことを伝える", () => {
        const { $, button } = renderGantt({ today: "2027-01-01" })
        const status = () => $(".vox-gantt-status").textContent
        click(button("今日"))
        expect(status()).toBe("表示している期間の外にあります。")
        click($(row("plan")))
        click($('[data-vox-event="e1"]'))
        type($<HTMLInputElement>("dialog input[type=date]"), "2027-02-01")
        click(button("保存"))
        expect(status()).toBe("表示している期間の外にあります。")
    })
    it("出せる項目が無ければ、「⋮」を出さない", () => {
        const features = Object.fromEntries(
            ["taskAdd", "taskEdit", "taskMove", "taskDuplicate", "taskDelete", "barCreate"].map(
                (name) => [name, false],
            ),
        )
        const { $$, rerender } = renderGantt({ features })
        expect($$(".vox-gantt-row-menu")).toHaveLength(0)
        rerender({ features: { ...features, taskDelete: true } })
        expect($$(".vox-gantt-row-menu")).toHaveLength(4)
    })
    it("同じ理由でもう一度断られたら、出し直す", () => {
        vi.useFakeTimers()
        try {
            const { $, $$ } = renderGantt({ onBeforeChange: () => "締め切り後です" })
            const move = () => drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)])
            move()
            const first = $(".vox-gantt-status > span")
            act(() => void vi.advanceTimersByTime(4000))
            move()
            expect($(".vox-gantt-status > span")).not.toBe(first)
            act(() => void vi.advanceTimersByTime(4000))
            expect($(".vox-gantt-status").textContent).toBe("締め切り後です")
            act(() => void vi.advanceTimersByTime(4000))
            expect($$(".vox-gantt-status[data-notice]")).toHaveLength(0)
        } finally {
            vi.useRealTimers()
        }
    })
    it("編集できない行とバーに印を付ける。全体が閲覧だけなら付けない", () => {
        const tasks = DATA.tasks.map((t) => (t.id === "research" ? { ...t, readOnly: true } : t))
        const { $, $$, rerender } = renderGantt({ data: { ...DATA, tasks } })
        expect($$("[data-locked]")).toHaveLength(2)
        expect($(`${row("research")} [role=img]`).getAttribute("aria-label")).toBe("編集できません")
        expect($(bar("b1")).getAttribute("aria-label")).toContain("編集できません")
        rerender({ readOnly: true })
        expect($$("[data-locked]")).toHaveLength(0)
    })
    it("メニューから引き始めた矢印は、つなぐ先を押すとつながる", () => {
        const { $, data, button } = renderGantt()
        rightClick($(bar("b2")))
        click(button("別のバーへ矢印を引く", $("[role=menu]")))
        expect($(".vox-gantt-status").textContent).toContain("つなぐ先のバー")
        click($(bar("b3")), COLUMN * 12, middle(3))
        expect(data().links?.[1]).toMatchObject({ from: "b2", to: "b3" })
    })
    it("隣り合うバーでは、重なる側の点に印を付ける", () => {
        const next = { id: "b4", taskId: "research", start: "2026-05-06", end: "2026-05-08" }
        const { $, $$ } = renderGantt({ data: { ...DATA, bars: [...DATA.bars, next] } })
        expect($$("[data-crowded]")).toHaveLength(2)
        expect($(`${bar("b1")} [data-crowded]`).dataset.voxDot).toBe("end")
        expect($(`${bar("b4")} [data-crowded]`).dataset.voxDot).toBe("start")
    })
    it("期間の外へ続く側は、伸縮のつかみを出さない", () => {
        const { $$ } = renderGantt({ startDate: "2026-05-03" })
        const edges = $$(`${bar("b1")} [data-vox-edge]`).map((el) => el.dataset.voxEdge)
        expect(edges).toEqual(["end"])
    })
    it("狭い見本では、日付を上に出す", () => {
        const { $, $$ } = renderGantt({ defaultScale: "week" })
        drag($(bar("b1")), [2, middle(1)], [90, middle(1)], { release: false })
        expect($("[data-ghost] .vox-gantt-bar-note").textContent).toMatch(/^\d+\/\d+ – \d+\/\d+$/)
        fire(window, pointer("pointercancel", 0, 0))
        expect($$("[data-ghost]")).toHaveLength(0)
    })
    it("ドラッグ中に中身がスクロールしたら、指している場所を求め直す", () => {
        const { $, bar: find } = renderGantt()
        const surface = $(".vox-gantt-timeline")
        drag($(bar("b1")), [10, middle(1)], [20, middle(1)], { release: false })
        surface.getBoundingClientRect = () => new DOMRect(-COLUMN * 10, 0, 1000, 200)
        fire($(".vox-gantt-scroller"), new Event("scroll"))
        fire(window, pointer("pointerup", 20, middle(1)))
        expect(find("b1")?.start).toBe("2026-05-11")
    })
    it("矢印の種類を、メニューから変えられる", () => {
        const { $, data, button } = renderGantt()
        rightClick($('[data-vox-link="l1"]'))
        press($("[role=menu]"), "Escape")
        // 選ぶと真ん中に出る「×」の上でも、同じメニューになる
        rightClick($(".vox-gantt-link-delete"))
        click(button("種類を変える: 始まり → 始まり", $("[role=menu]")))
        expect(data().links?.[0]).toEqual({ id: "l1", from: "b1", to: "b2", type: "SS" })
    })
    it("矢印やコピーのモードでも、ダブルクリックで編集できる", () => {
        const { $ } = renderGantt({ defaultMode: "link" })
        doubleClick($(bar("b1")), 10, middle(1))
        expect($("dialog")).toBeTruthy()
    })
    it("使えない側には、矢印を引き出す点を出さない", () => {
        const { $$, rerender } = renderGantt({ linkTypes: ["FS"] })
        expect($$('[data-vox-dot="start"]')).toHaveLength(0)
        expect($$('[data-vox-dot="end"]')).toHaveLength(3)
        rerender({ linkTypes: [] })
        expect($$("[data-vox-dot]")).toHaveLength(0)
    })
})

describe("イベント", () => {
    it("見出しのボタンから、今日のイベントを足せる", () => {
        const { $, button, rerender, $$ } = renderGantt()
        const add = $<HTMLButtonElement>(".vox-gantt-events-label button")
        expect(add.tabIndex).toBe(0)
        click(add)
        expect($<HTMLInputElement>("dialog input[type=date]").value).toBe("2026-05-07")
        click(button("キャンセル"))
        rerender({ readOnly: true })
        expect($$(".vox-gantt-events-label button")).toHaveLength(0)
    })
    it("足す・題名が空なら受け付けない・消す", async () => {
        const { $, data, button } = renderGantt()
        click(button("イベントを追加: 2026年5月1日(金)"))
        click(button("追加", $("dialog")))
        expect($("[role=alert]")).toBeTruthy()
        type($<HTMLInputElement>("dialog input"), "公開日")
        click(button("追加", $("dialog")))
        expect(data().events?.[1]).toMatchObject({ date: "2026-05-01", title: "公開日" })
        click($('[data-vox-event="e1"]'))
        click(button("削除", $("dialog")))
        await settle()
        expect(data().events).toHaveLength(1)
    })
    it("1 列に何日も入る目盛りでも、早い日から並べる", () => {
        const events = ["2026-05-08", "2026-05-05", "2026-05-06"].map((date) => ({
            id: date,
            date,
            title: date,
        }))
        const { $, $$, button } = renderGantt({ data: { ...DATA, events }, defaultScale: "week" })
        expect($("[data-vox-event]").textContent).toBe("2026-05-05")
        click(button("+2"))
        const items = $$("[role=menuitem]").map((el) => el.textContent?.slice(0, 3))
        expect(items).toEqual(["5/5", "5/6", "5/8"])
    })
    it("同じ日に 2 件以上あれば、一覧から選ぶ", () => {
        const onEventClick = vi.fn()
        const second = { id: "e2", date: "2026-05-08", title: "説明会" }
        const events = [...(DATA.events ?? []), second]
        const { $, button } = renderGantt({
            data: { ...DATA, events },
            components: { EventEditor: null },
            onEventClick,
        })
        click(button("+1"))
        click(button("5/8 説明会", $("[role=menu]")))
        expect(onEventClick).toHaveBeenCalledWith(second)
    })
})

describe("ホストからの制御", () => {
    it("readOnly では何も変えられない", () => {
        const onChange = vi.fn()
        const { $, $$, key } = renderGantt({ readOnly: true, onChange })
        drag($(bar("b1")), [10, middle(1)], [100, middle(1)])
        drag($(".vox-gantt-timeline"), [600, middle(0)], [700, middle(0)])
        doubleClick($(bar("b1")), 10, middle(1))
        doubleClick($(`${row("plan")} .vox-gantt-cell-text`))
        key("Delete")
        expect(onChange).not.toHaveBeenCalled()
        expect($$("dialog, .vox-gantt-inline-input, [data-vox-grip]")).toHaveLength(0)
    })
    it("行ごとの readOnly は、その行とバーに効く", () => {
        const tasks = DATA.tasks.map((t) => (t.id === "research" ? { ...t, readOnly: true } : t))
        const { $, data, key } = renderGantt({ data: { ...DATA, tasks } })
        const before = data()
        drag($(bar("b1")), [10, middle(1)], [100, middle(1)])
        // 中に変えられない行があれば、親も消せない
        click($(`${row("plan")} .vox-gantt-cell-text`))
        key("Delete")
        expect(data()).toBe(before)
        drag($(bar("b2")), [150, middle(2)], [150 + COLUMN, middle(2)])
        expect(data()).not.toBe(before)
    })
    it("features を関数にすると、対象ごとに決められる", () => {
        const { $, bar: find } = renderGantt({
            features: { barMove: ({ bar }) => bar?.id !== "b1", barResize: false },
        })
        drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)])
        drag($(bar("b2")), [150, middle(2)], [150 + COLUMN, middle(2)])
        expect(find("b1")?.start).toBe("2026-05-01")
        expect(find("b2")?.start).toBe("2026-05-07")
        expect($(bar("b1")).querySelector("[data-vox-edge]")).toBeNull()
    })
    it("onBeforeChange で取り消し・理由・差し替えができる", () => {
        const onBeforeChange = vi.fn<NonNullable<VoxGanttProps["onBeforeChange"]>>()
        const { $, data, bar: find } = renderGantt({ onBeforeChange })
        const move = () => drag($(bar("b1")), [10, middle(1)], [10 + COLUMN, middle(1)])
        onBeforeChange.mockReturnValueOnce(false)
        move()
        onBeforeChange.mockReturnValueOnce("締め切り後です")
        move()
        expect(data()).toBe(DATA)
        expect($(".vox-gantt-status").textContent).toBe("締め切り後です")
        onBeforeChange.mockImplementationOnce((next) => ({ ...next, links: [] }))
        move()
        expect(find("b1")?.start).toBe("2026-05-02")
        expect(data().links).toEqual([])
    })
    it("onChange を反映しなければ画面は変わらず、やり直しにも残らない", () => {
        const { container } = mount(
            <VoxGantt locale="ja" data={DATA} startDate="2026-05-01" endDate="2026-06-30" />,
        )
        const target = container.querySelector<HTMLElement>(bar("b1"))
        if (!target) throw new Error()
        drag(target, [10, middle(1)], [100, middle(1)])
        expect(target.style.left).toBe("0px")
        for (const name of ["元に戻す", "やり直す"]) {
            const button = container.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)
            expect(button?.disabled).toBe(true)
        }
    })
    it("data を渡さなければ、自分で状態を持つ", () => {
        const onChange = vi.fn()
        const { container } = mount(
            <VoxGantt defaultData={DATA} startDate="2026-05-01" onChange={onChange} />,
        )
        const target = container.querySelector<HTMLElement>(bar("b1"))
        if (target) drag(target, [10, middle(1)], [10 + COLUMN, middle(1)])
        expect(target?.style.left).toBe(`${COLUMN}px`)
        expect(onChange).toHaveBeenCalledOnce()
    })
    it("データの包みを毎回作り直しても、元に戻せる", () => {
        let { tasks, bars, links, events } = DATA
        const element = () => (
            <VoxGantt
                locale="ja"
                startDate="2026-05-01"
                data={{ tasks, bars, links, events }}
                onChange={(next) => {
                    ;({ tasks, bars, links, events } = next)
                }}
            />
        )
        const { container, rerender } = mount(element())
        const target = container.querySelector<HTMLElement>(bar("b1"))
        if (target) drag(target, [10, middle(1)], [10 + COLUMN, middle(1)])
        rerender(element())
        const undo = container.querySelector<HTMLButtonElement>('[aria-label="元に戻す"]')
        if (undo) click(undo)
        expect(bars).toBe(DATA.bars)
    })
    it("言語の書き方が誤っていても落ちない", () => {
        const { container, rerender } = mount(<VoxGantt locale="ja_JP" />)
        expect(container.textContent).toContain("作業項目がありません")
        expect(container.querySelector(".vox-gantt")?.getAttribute("lang")).toBe("ja-JP")
        for (const locale of ["", "???"]) {
            rerender(<VoxGantt locale={locale} />)
            expect(container.textContent).toContain("No tasks yet")
        }
    })
    it("非表示の間に作られたら、見えたときに今日を出す", () => {
        const { $, rerender } = renderGantt({ endDate: "2026-12-31", today: "2026-08-01" })
        const scroller = $(".vox-gantt-scroller")
        const expected = scroller.scrollLeft
        expect(expected).toBeGreaterThan(0)
        // 非表示の要素は、scrollLeft に入れた値を捨てる
        scroller.scrollLeft = 0
        Object.defineProperty(scroller, "clientWidth", { value: 1000, configurable: true })
        rerender({ endDate: "2026-12-31", today: "2026-08-01", className: "shown" })
        expect(scroller.scrollLeft).toBe(expected)
        // その後は、利用者が動かした位置を変えない
        scroller.scrollLeft = 40
        rerender({ endDate: "2026-12-31", today: "2026-08-01", className: "again" })
        expect(scroller.scrollLeft).toBe(40)
    })
    it("外でデータが変わったら、古い履歴は使わない", () => {
        const view = (data: GanttData, onChange: (next: GanttData) => void) => (
            <VoxGantt locale="ja" data={data} startDate="2026-05-01" onChange={onChange} />
        )
        let data = DATA
        const { container, rerender } = mount(view(data, (next) => (data = next)))
        const target = container.querySelector<HTMLElement>(bar("b1"))
        if (target) drag(target, [10, middle(1)], [10 + COLUMN, middle(1)])
        const undo = () => container.querySelector<HTMLButtonElement>('[aria-label="元に戻す"]')
        rerender(view(data, () => {}))
        expect(undo()?.disabled).toBe(false)
        rerender(view(structuredClone(data), () => {}))
        expect(undo()?.disabled).toBe(true)
    })
    it("ref から操作できる", () => {
        const { $, $$, handle } = renderGantt({ defaultCollapsedIds: ["plan"] })
        expect($$(bar("b1"))).toHaveLength(0)
        act(() => handle().scrollToBar("b1"))
        expect($$(bar("b1"))).toHaveLength(1)
        act(() => handle().select({ type: "bar", id: "b1" }))
        expect($(bar("b1")).getAttribute("aria-pressed")).toBe("true")
        act(() => handle().openBarEditor("b1"))
        expect($("dialog")).toBeTruthy()
        expect(handle().getData()).toBe(DATA)
    })
})
