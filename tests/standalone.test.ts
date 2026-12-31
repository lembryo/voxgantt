import { act } from "react"
import { expect, it, vi } from "vitest"
import { createGantt } from "../src/standalone"
import { COLUMN, DATA, drag, ROW } from "./helpers"

it("React を書かずに、置く・変える・取り除く", () => {
    const container = document.createElement("div")
    document.body.append(container)
    const onChange = vi.fn()
    const options = { data: DATA, startDate: "2026-05-01", onChange }
    let gantt!: ReturnType<typeof createGantt>
    act(() => {
        gantt = createGantt(container, options)
    })
    const bar = () => container.querySelector<HTMLElement>('[data-vox-bar="b1"]')
    const target = bar()
    if (!target) throw new Error("bar is missing")

    drag(target, [10, ROW * 1.5], [10 + COLUMN, ROW * 1.5])
    expect(gantt.getData().bars[0]?.start).toBe("2026-05-02")
    expect(bar()?.style.left).toBe(`${COLUMN}px`)
    expect(onChange).toHaveBeenCalledOnce()

    drag(bar() as HTMLElement, [10, ROW * 1.5], [10 + COLUMN, ROW * 1.5])
    // 続けて呼んでも、1 回ずつ効く
    act(() => {
        gantt.undo()
        gantt.undo()
    })
    expect(gantt.getData()).toBe(DATA)
    act(() => gantt.setOptions({ locale: "ja", data: { tasks: [], bars: [] } }))
    expect(container.textContent).toContain("作業項目がありません")
    act(() => gantt.destroy())
    act(() => gantt.setOptions({ locale: "en" }))
    expect(container.innerHTML).toBe("")
    container.remove()
})
