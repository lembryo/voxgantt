import { useEffect } from "react"
import { describeBar, isLocked, taskOf, type GanttView } from "../../engine/view"
import { useGantt } from "../../hooks/useGantt"

/** お知らせを出しておく時間。 */
const NOTICE_MS = 6000

const statusText = (view: GanttView): string => {
    const { selection, labels, mode, bars, state } = view
    if (state.notice !== null) return state.notice.text
    const bar = selection?.type === "bar" ? bars.byId.get(selection.id)?.bar : undefined
    if (state.linking !== null) {
        const target = bar && bar.id !== state.linking ? describeBar(view, bar) : null
        return [target, labels.hintLinkFrom].filter(Boolean).join(" / ")
    }
    if (bar) return describeBar(view, bar)
    if (mode === "link") return labels.hintLink
    if (mode === "copy") return labels.hintCopy
    const task = selection?.type === "task" ? taskOf(view, selection.id) : undefined
    return [task?.name, isLocked(view, task) && labels.locked].filter(Boolean).join(", ")
}

/** 選んでいるものの説明と、操作のお知らせ。隠していても、読み上げソフトには伝わる。 */
export const StatusBar = () => {
    const { view, actions, props } = useGantt()
    const { notice } = view.state
    const { clearNotice } = actions

    useEffect(() => {
        if (notice === null) return
        const timer = setTimeout(clearNotice, NOTICE_MS)
        return () => clearTimeout(timer)
    }, [notice, clearNotice])

    return (
        <div
            className="vox-gantt-status"
            data-hidden={props.statusBar === false || undefined}
            data-notice={notice !== null || undefined}
            role="status"
        >
            {/* 同じ文でも要素を作り直し、読み上げソフトにもう一度伝える。 */}
            <span key={notice?.id}>{statusText(view)}</span>
        </div>
    )
}
