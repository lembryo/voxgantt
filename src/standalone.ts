import { createElement, createRef } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import type { GanttData, VoxGanttHandle, VoxGanttProps } from "./types"
import { VoxGantt } from "./index"

export * from "./index"
/** 部品の差し替え（components や列の render）で使う。 */
export { createElement }

export type GanttOptions = Omit<VoxGanttProps, "ref" | "defaultData">

export type GanttInstance = VoxGanttHandle & {
    /** 渡した項目だけを差し替える。data を渡すと、表示中のデータを置き換える。 */
    setOptions: (options: Partial<GanttOptions>) => void
    destroy: () => void
}

/**
 * React を使わない画面にガントチャートを置く。
 * 編集の結果は自動で画面に反映され、onChange にも届く。
 */
export const createGantt = (container: Element, initial: GanttOptions = {}): GanttInstance => {
    const root = createRoot(container)
    const ref = createRef<VoxGanttHandle>()
    let options = initial
    let data: GanttData = initial.data ?? { tasks: [], bars: [] }

    const render = () =>
        root.render(
            createElement(VoxGantt, {
                ...options,
                ref,
                data,
                onChange: (next, change) => {
                    data = next
                    render()
                    options.onChange?.(next, change)
                },
            }),
        )
    // すぐに操作を呼べるよう、最初の描画だけは終わるまで待つ。
    flushSync(render)

    return {
        ...(ref.current as VoxGanttHandle),
        getData: () => data,
        setOptions: (next) => {
            options = { ...options, ...next }
            if (next.data) data = next.data
            render()
        },
        destroy: () => root.unmount(),
    }
}
