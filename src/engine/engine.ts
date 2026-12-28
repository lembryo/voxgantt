import type { GanttOptions } from "../types"
import { createActions, type GanttActions } from "./actions"
import { initialState, type EngineState } from "./state"
import { createViewBuilder, type GanttView } from "./view"

/**
 * ガントチャートの状態と操作。React にも DOM にも依存しない。
 *
 * 画面側は次の順で使う。
 * 1. subscribe / getState で状態の変化を受け取る
 * 2. build(options, state) で、描くための値（view）を作る
 * 3. 描き終えたら setOptions で最新の設定を渡す
 * 4. 利用者の操作を actions に伝える
 */
export type GanttEngine = {
    getState: () => EngineState
    subscribe: (listener: () => void) => () => void
    setOptions: (options: GanttOptions) => void
    build: (options: GanttOptions, state: EngineState) => GanttView
    /** 最新の設定と状態での view。イベントの処理の中で使う。 */
    view: () => GanttView
    actions: GanttActions
}

export const createEngine = (initial: GanttOptions): GanttEngine => {
    let options = initial
    let state = initialState(initial)
    const listeners = new Set<() => void>()
    const build = createViewBuilder()
    const view = () => build(options, state)

    const actions = createActions({
        view,
        patch: (changes) => {
            state = { ...state, ...changes }
            for (const listener of listeners) listener()
        },
    })
    return {
        getState: () => state,
        subscribe: (listener) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        setOptions: (next) => {
            options = next
        },
        build,
        view,
        actions,
    }
}
