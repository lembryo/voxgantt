import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react"
import { useGantt } from "../../hooks/useGantt"
import type { ToolbarItem } from "../../types"
import { Button, IconButton } from "../atoms/Button"
import { SegmentedControl } from "../molecules/SegmentedControl"

const DEFAULT_ITEMS: ToolbarItem[] = [
    "addTask",
    "undo",
    "mode",
    "collapse",
    "bars",
    "scale",
    "today",
    "fullscreen",
]

/** 既定のツールバー。props.toolbar で、出すものと順番を選べる。 */
export const Toolbar = () => {
    const { view, actions, props, refocus, refocusQuietly } = useGantt()
    const { labels, can, offers, mode, scale, showBars, canUndo, canRedo } = view
    const { fullscreen } = view.state
    const ref = useRef<HTMLDivElement>(null)

    // 履歴を使い切ると、押したボタンが無効になる。フォーカスが宙に浮く前に、図へ移す。
    useLayoutEffect(() => {
        if (ref.current?.querySelector("button:disabled:focus")) refocus()
    }, [canUndo, canRedo, refocus])

    /** マウスで押したときは図にフォーカスを置き、続けてキーで操作できるようにする。 */
    const onMouseDown = (e: MouseEvent) => {
        const { target } = e
        if (!(target instanceof Element)) return
        if (!target.closest(".vox-gantt-toolbar-item button")) return
        e.preventDefault()
        refocusQuietly()
    }

    if (props.toolbar === false) return null
    const items = Array.isArray(props.toolbar) ? props.toolbar : DEFAULT_ITEMS

    const render: Record<ToolbarItem, () => ReactNode> = {
        addTask: () =>
            can("taskAdd") && (
                <Button icon="plus" onClick={() => actions.addTask()}>
                    {labels.addTask}
                </Button>
            ),
        undo: () =>
            can("undo") && (
                <>
                    <IconButton
                        icon="undo"
                        label={labels.undo}
                        disabled={!canUndo}
                        onClick={actions.undo}
                    />
                    <IconButton
                        icon="redo"
                        label={labels.redo}
                        disabled={!canRedo}
                        onClick={actions.redo}
                    />
                </>
            ),
        mode: () => {
            const options = [
                { value: "select" as const, label: labels.modeSelect },
                ...(offers("linkCreate")
                    ? [{ value: "link" as const, label: labels.modeLink }]
                    : []),
                ...(offers("barCopy") ? [{ value: "copy" as const, label: labels.modeCopy }] : []),
            ]
            return (
                options.length > 1 && (
                    <SegmentedControl
                        label={labels.modeGroup}
                        value={mode}
                        options={options}
                        onChange={actions.setMode}
                    />
                )
            )
        },
        collapse: () => (
            <>
                <IconButton icon="expand" label={labels.expandAll} onClick={actions.expandAll} />
                <IconButton
                    icon="collapse"
                    label={labels.collapseAll}
                    onClick={actions.collapseAll}
                />
            </>
        ),
        bars: () => (
            <Button aria-pressed={showBars} onClick={() => actions.setShowBars(!showBars)}>
                {labels.showBars}
            </Button>
        ),
        scale: () => (
            <SegmentedControl
                label={labels.scaleGroup}
                value={scale}
                options={[
                    { value: "day", label: labels.scaleDay },
                    { value: "week", label: labels.scaleWeek },
                    { value: "month", label: labels.scaleMonth },
                ]}
                onChange={actions.setScale}
            />
        ),
        today: () => <Button onClick={actions.showToday}>{labels.today}</Button>,
        fullscreen: () => (
            <IconButton
                icon="fullscreen"
                label={labels.fullscreen}
                aria-pressed={fullscreen}
                onClick={() => actions.setFullscreen(!fullscreen)}
            />
        ),
    }

    return (
        <div
            ref={ref}
            className="vox-gantt-toolbar"
            role="toolbar"
            aria-label={labels.chart}
            onMouseDown={onMouseDown}
        >
            {items.map((item) => {
                const content = render[item]()
                return (
                    content && (
                        <div key={item} className="vox-gantt-toolbar-item" data-item={item}>
                            {content}
                        </div>
                    )
                )
            })}
            {props.toolbarExtra && (
                <div className="vox-gantt-toolbar-extra">{props.toolbarExtra}</div>
            )}
        </div>
    )
}
