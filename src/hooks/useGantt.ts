import { createContext, use, type RefObject } from "react"
import type { GanttActions } from "../engine/actions"
import type { GanttView } from "../engine/view"
import type { VoxGanttProps } from "../types"
import type { Viewport } from "./useViewport"

/** 画面の部品が共有する値。 */
export type GanttContextValue = {
    view: GanttView
    /** 最新の view。ドラッグなど、描画をまたぐ処理で使う。 */
    getView: () => GanttView
    actions: GanttActions
    props: VoxGanttProps
    /** スクロールする枠と、その中で描く範囲。 */
    scrollerRef: RefObject<HTMLDivElement | null>
    headRef: RefObject<HTMLDivElement | null>
    viewport: Viewport
    tableWidth: number
    /** 図にフォーカスを戻し、キー操作を続けられるようにする。 */
    refocus: () => void
}

export const GanttContext = createContext<GanttContextValue | null>(null)

export const useGantt = (): GanttContextValue => {
    const value = use(GanttContext)
    if (!value) throw new Error("useGantt must be used inside <VoxGantt>")
    return value
}
