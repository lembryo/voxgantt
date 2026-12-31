import { createElement, createRef } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { VoxGantt } from "./index"
import type { GanttData, VoxGanttHandle, VoxGanttProps } from "./types"

export * from "./index"
/** 部品の差し替え（components や列の render）で使う。 */
export { createElement }

export type CreateGanttOptions = Omit<VoxGanttProps, "ref" | "defaultData">

export type GanttInstance = VoxGanttHandle & {
    /** 渡した項目だけを差し替える。data を渡すと、表示中のデータを置き換える。 */
    setOptions: (options: CreateGanttOptions) => void
    /** 画面から取り除く。 */
    destroy: () => void
}

/**
 * React を使わない画面にガントチャートを置く。
 * 編集の結果は自動で画面に反映され、onChange にも届く。
 */
export const createGantt = (
    container: Element,
    initial: CreateGanttOptions = {},
): GanttInstance => {
    const root = createRoot(container)
    const ref = createRef<VoxGanttHandle>()
    let options = initial
    let data: GanttData = initial.data ?? { tasks: [], bars: [] }
    let destroyed = false

    const element = () =>
        createElement(VoxGantt, {
            ...options,
            ref,
            data,
            onChange: (next, change) => {
                data = next
                render()
                options.onChange?.(next, change)
            },
        })
    // 戻り値のメソッドを続けて呼んでも新しいデータを見られるよう、描き終わるまで待つ。
    const render = () => {
        if (!destroyed) flushSync(() => root.render(element()))
    }
    render()

    return {
        ...(ref.current as VoxGanttHandle),
        getData: () => data,
        setOptions: (next) => {
            options = { ...options, ...next }
            if (next.data) data = next.data
            render()
        },
        destroy: () => {
            destroyed = true
            root.unmount()
        },
    }
}
