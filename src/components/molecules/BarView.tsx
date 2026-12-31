import type { ComponentType, CSSProperties } from "react"
import { readableText } from "../../model/color"
import type { BarRect } from "../../model/layout"
import type { Side } from "../../model/links"
import type { BarContentProps, GanttBar, GanttTask } from "../../types"
import { Icon } from "../atoms/Icon"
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
    /** 矢印を引き出せる端。 */
    dots?: Side[]
    /** 隣のバーが近く、点が重なる端。 */
    crowded?: Side[]
    /** 補足の代わりに、上に出す文字。狭い見本の日付に使う。 */
    caption?: string
    /** 編集禁止の印を付ける。 */
    locked?: boolean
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
    const note = props.caption ?? bar.note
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
            data-locked={props.locked || undefined}
            data-clipped-start={rect.clippedStart || undefined}
            data-clipped-end={rect.clippedEnd || undefined}
        >
            <div className="vox-gantt-bar-body">
                {progress > 0 && !bar.milestone && (
                    <div className="vox-gantt-bar-progress" style={{ width: `${progress}%` }} />
                )}
                {props.locked && (
                    <span className="vox-gantt-bar-lock">
                        <Icon name="lock" />
                    </span>
                )}
                <Content bar={bar} task={task} label={label} />
            </div>
            {note && <span className="vox-gantt-bar-note">{note}</span>}
            {/* 期間の外へ続く側は、本当の端が見えていないので、伸縮させない。 */}
            {props.resizable && !rect.clippedStart && (
                <span className="vox-gantt-bar-edge" data-vox-edge="start" />
            )}
            {props.resizable && !rect.clippedEnd && (
                <span className="vox-gantt-bar-edge" data-vox-edge="end" />
            )}
            {props.dots?.map((side) => (
                <span
                    key={side}
                    className="vox-gantt-bar-dot"
                    data-vox-dot={side}
                    data-crowded={props.crowded?.includes(side) || undefined}
                />
            ))}
        </div>
    )
}
