import { useLayoutEffect, useState, useSyncExternalStore } from "react"
import { GanttLayout } from "./components/templates/GanttLayout"
import { createEngine } from "./engine/engine"
import type { VoxGanttProps } from "./types"

/** ガントチャート。親の要素の大きさいっぱいに広がる。 */
export const VoxGantt = (props: VoxGanttProps) => {
    const [engine] = useState(() => createEngine(props))
    const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState)
    useLayoutEffect(() => engine.setOptions(props))
    return <GanttLayout engine={engine} view={engine.build(props, state)} props={props} />
}
