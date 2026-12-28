import { memo, type ComponentType, type CSSProperties } from "react"
import type { BarRect } from "../../core/bars"
import { readableText } from "../../core/color"
import type { BarContentProps, GanttBar, GanttTask } from "../../types"

type Props = {
    bar: GanttBar
    task: GanttTask
    label: string
    /** 読み上げと吹き出しに使う説明。 */
    description: string
    rect: BarRect
    selected?: boolean
    /** ドラッグ中の元のバー。 */
    dimmed?: boolean
    /** ドラッグ先の見本。 */
    ghost?: "ok" | "blocked"
    /** 貼り付けの元。 */
    copied?: boolean
    /** 矢印のつなぎ先の候補。 */
    target?: "ok" | "blocked"
    movable?: boolean
    resizable?: boolean
    linkable?: boolean
    Content: ComponentType<BarContentProps>
}

const sameRect = (a: BarRect, b: BarRect) =>
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.clippedStart === b.clippedStart &&
    a.clippedEnd === b.clippedEnd

const equal = (a: Props, b: Props): boolean =>
    (Object.keys({ ...a, ...b }) as (keyof Props)[]).every((key) =>
        key === "rect" ? sameRect(a.rect, b.rect) : Object.is(a[key], b[key]),
    )

/** 1 本のバー。操作は親がまとめて受け取り、data 属性で見分ける。 */
export const BarView = memo((props: Props) => {
    const { bar, task, label, rect, Content } = props
    const color = bar.color ?? task.color
    const style = {
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        ...(color && { "--vox-bar-color": color }),
        ...(color && { "--vox-bar-text": readableText(color) }),
    } as CSSProperties
    const progress = Math.min(100, Math.max(0, bar.progress ?? 0))
    return (
        <div
            className={`vox-gantt-bar ${bar.className ?? ""}`.trimEnd()}
            style={style}
            role={props.ghost ? undefined : "button"}
            aria-hidden={props.ghost ? true : undefined}
            aria-label={props.ghost ? undefined : props.description}
            aria-pressed={props.ghost ? undefined : Boolean(props.selected)}
            title={props.description}
            data-vox-bar={props.ghost ? undefined : bar.id}
            data-variant={bar.milestone ? "milestone" : (bar.variant ?? "solid")}
            data-selected={props.selected || undefined}
            data-dimmed={props.dimmed || undefined}
            data-ghost={props.ghost}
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
}, equal)
BarView.displayName = "BarView"
