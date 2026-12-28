import { useEffect } from "react"
import { useLatest } from "../../hooks/useControlled"
import { useGanttContext } from "../../state/context"
import { describeBar } from "../../state/describe"
import type { GanttState } from "../../state/types"

const NOTICE_MS = 6000

const statusText = (gantt: GanttState): string => {
    const { notice, selection, labels, mode } = gantt
    if (notice !== null) return notice
    if (selection?.type === "bar") return describeBar(gantt, selection.id)
    if (mode === "link") return labels.hintLink
    if (mode === "copy") return labels.hintCopy
    if (selection?.type === "task") return gantt.tree.byId.get(selection.id)?.task.name ?? ""
    return ""
}

/** 選んでいるものの説明と、操作のお知らせ。読み上げソフトにも伝わる。 */
export const StatusBar = () => {
    const gantt = useGanttContext()
    const { notice, props } = gantt
    const setNotice = useLatest(gantt.setNotice)

    useEffect(() => {
        if (notice === null) return
        const timer = setTimeout(() => setNotice.current(null), NOTICE_MS)
        return () => clearTimeout(timer)
    }, [notice, setNotice])

    return (
        <div
            className="vox-gantt-status"
            data-hidden={props.statusBar === false || undefined}
            data-notice={notice !== null || undefined}
            role="status"
        >
            {statusText(gantt)}
        </div>
    )
}
