import type {
    GanttBar,
    GanttData,
    GanttEvent,
    GanttMenuItem,
    GanttMode,
    GanttOptions,
    GanttScale,
    GanttSelection,
    GanttTask,
} from "../types"

export type Dialog =
    | { type: "bar"; bar: GanttBar; task: GanttTask; isNew: boolean }
    | { type: "event"; event: GanttEvent; isNew: boolean }

export type MenuState = { items: GanttMenuItem[]; x: number; y: number }

/** 見える位置に出したいもの。同じ場所を続けて頼めるよう、毎回新しいオブジェクトを作る。 */
export type Reveal =
    { type: "date"; day: number } | { type: "task"; id: string } | { type: "bar"; id: string }

/** ホストが props で渡せるが、渡さなければ voxgantt が持つ値。 */
export type OwnValues = {
    data: GanttData
    scale: GanttScale
    mode: GanttMode
    showBars: boolean
    collapsedIds: string[]
    selection: GanttSelection
}

/** エンジンが持つ状態のすべて。 */
export type EngineState = OwnValues & {
    /**
     * 元に戻すための、データの履歴。いまの位置は、表示中のデータと同じものを探して決める。
     * 見つからなければ、外でデータが変わったので、この履歴は使えない。
     */
    history: { entries: GanttData[]; canRedo: boolean }
    copied: GanttBar | null
    /** メニューから矢印を引き始めたバーの id。次に選んだバーへつなぐ。 */
    linking: string | null
    editing: { taskId: string; columnId: string } | null
    dialog: Dialog | null
    menu: MenuState | null
    confirm: { message: string; answer: (ok: boolean) => void } | null
    /** お知らせ。同じ文でも出し直したと分かるよう、番号を付ける。 */
    notice: { id: number; text: string } | null
    fullscreen: boolean
    reveal: Reveal | null
}

const EMPTY: GanttData = { tasks: [], bars: [] }

export const initialState = (options: GanttOptions): EngineState => {
    const data = options.data ?? options.defaultData ?? EMPTY
    return {
        data,
        scale: options.defaultScale ?? "day",
        mode: options.defaultMode ?? "select",
        showBars: options.defaultShowBars ?? true,
        collapsedIds: options.defaultCollapsedIds ?? [],
        selection: options.defaultSelection ?? null,
        history: { entries: [data], canRedo: false },
        copied: null,
        linking: null,
        editing: null,
        dialog: null,
        menu: null,
        confirm: null,
        notice: null,
        fullscreen: false,
        reveal: null,
    }
}
