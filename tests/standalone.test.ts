import { act } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { createGantt } from "../src/standalone"

it("React を使わずに置き、変え、片付ける", async () => {
    const container = document.createElement("div")
    document.body.append(container)
    const onChange = vi.fn()
    const gantt = createGantt(container, {
        data: { tasks: [{ id: "a", name: "Alpha" }], bars: [] },
        onChange,
        confirmDelete: "never",
    })
    expect(container).toHaveTextContent("Alpha")

    await act(async () =>
        gantt.setOptions({ data: { tasks: [{ id: "b", name: "Beta" }], bars: [] } }),
    )
    expect(container).toHaveTextContent("Beta")
    await act(async () => gantt.select({ type: "task", id: "b" }))
    expect(container.querySelector('[aria-selected="true"]')).toHaveTextContent("Beta")

    const scroller = container.querySelector(".vox-gantt-scroller") as Element
    await act(async () => {
        scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }))
    })
    expect(gantt.getData().tasks).toEqual([])
    expect(onChange).toHaveBeenCalledTimes(1)
    await act(async () => gantt.undo())
    expect(container).toHaveTextContent("Beta")

    await act(async () => gantt.destroy())
    expect(container).toBeEmptyDOMElement()
})
