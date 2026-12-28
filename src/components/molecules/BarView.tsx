import type { ComponentType, CSSProperties } from "react"
import { readableText } from "../../model/color"
import type { BarRect } from "../../model/layout"
import type { BarContentProps, GanttBar, GanttTask } from "../../types"
import { BarContent } from "./BarContent"

type Props = {
    bar: GanttBar
    task: GanttTask
    rect: BarRect
    label: string
    /** 読み上げと吹き出しに使う説明。 */
    description?: string
    /** ドラッグ先の見本。操作も読み上げもしない。 */
    ghost?: "ok" | "blocked"
    selected?: boolean
    /** 動かしている最中の、元の位置のバー。 */
    dimmed?: boolean
    /** 貼り付けの元。 */
    copied?: boolean
    /** 引いている矢印の、つなぎ先の候補。 */
    target?: "ok" | "blocked"
    movable?: boolean
    resizable?: boolean
    linkable?: boolean
    Content?: ComponentType<BarContentProps>
}

/** 1 本のバー。操作は親がまとめて受け取り、data-vox-* で見分ける。 */
export const BarView = (props: Props) => {
    const { bar, task, label, rect, ghost, Content = BarContent } = props
    const color = bar.color ?? task.color
    const style = {
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        ...(color && { "--vox-bar-color": color, "--vox-bar-text": readableText(color) }),
    } as CSSProperties
    const progress = Math.min(100, Math.max(0, bar.progress ?? 0))
    const identity = ghost
        ? { "aria-hidden": true, "data-ghost": ghost }
        : {
              role: "button",
              "aria-label": props.description,
              "aria-pressed": Boolean(props.selected),
              title: props.description,
              "data-vox-bar": bar.id,
          }
    return (
        <div
            {...identity}
            className={`vox-gantt-bar ${bar.className ?? ""}`.trimEnd()}
            style={style}
            data-variant={bar.milestone ? "milestone" : (bar.variant ?? "solid")}
            data-selected={props.selected || undefined}
            data-dimmed={props.dimmed || undefined}
            data-copied={props.copied || undefined}
            data-target={props.target}
            data-movable={props.movable || undefined}
            data-clipped-start={rect.clippedStart || undefined}
            data-clipped-end={rect.clippedEnd || undefined}
        >
            <div className="vox-gantt-bar-body">
                {progress > 0 && !bar.milestone && (
                    <div className="vox-gantt-bar-progress" style={{ width: `${progress}%` }} />
                )}
                <Content bar={bar} task={task} label={label} />
            </div>
            {bar.note && <span className="vox-gantt-bar-note">{bar.note}</span>}
            {props.resizable && (
                <>
                    <span className="vox-gantt-bar-edge" data-vox-edge="start" />
                    <span className="vox-gantt-bar-edge" data-vox-edge="end" />
                </>
            )}
            {props.linkable && (
                <>
                    <span className="vox-gantt-bar-dot" data-vox-dot="start" />
                    <span className="vox-gantt-bar-dot" data-vox-dot="end" />
                </>
            )}
        </div>
    )
}
