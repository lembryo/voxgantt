import { GanttLayout } from "./components/templates/GanttLayout"
import { useGantt } from "./state/useGantt"
import type { VoxGanttProps } from "./types"

/** ガントチャート。高さは親要素に合わせる。 */
export const VoxGantt = ({ ref, ...props }: VoxGanttProps) => {
    const { gantt, getState } = useGantt(props)
    return <GanttLayout gantt={gantt} getState={getState} handleRef={ref} />
}
