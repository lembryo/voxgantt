import type { ReactNode } from "react"
import { useGanttContext } from "../../state/context"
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

export const Toolbar = () => {
    const gantt = useGanttContext()
    const { props, labels, actions, can } = gantt
    if (props.toolbar === false) return null
    const items = Array.isArray(props.toolbar) ? props.toolbar : DEFAULT_ITEMS

    const render: Record<ToolbarItem, () => ReactNode> = {
        addTask: () =>
            can("taskAdd") && (
                <Button icon="plus" onClick={actions.addRootTask}>
                    {labels.addTask}
                </Button>
            ),
        undo: () =>
            can("undo") && (
                <>
                    <IconButton
                        icon="undo"
                        label={labels.undo}
                        disabled={!gantt.canUndo}
                        onClick={actions.undo}
                    />
                    <IconButton
                        icon="redo"
                        label={labels.redo}
                        disabled={!gantt.canRedo}
                        onClick={actions.redo}
                    />
                </>
            ),
        mode: () => {
            const options = [
                { value: "select" as const, label: labels.modeSelect },
                ...(can("linkCreate") ? [{ value: "link" as const, label: labels.modeLink }] : []),
                ...(can("barCopy") ? [{ value: "copy" as const, label: labels.modeCopy }] : []),
            ]
            return (
                options.length > 1 && (
                    <SegmentedControl
                        label={labels.modeGroup}
                        value={gantt.mode}
                        options={options}
                        onChange={gantt.setMode}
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
            <Button
                aria-pressed={gantt.showBars}
                onClick={() => gantt.setShowBars(!gantt.showBars)}
            >
                {labels.showBars}
            </Button>
        ),
        scale: () => (
            <SegmentedControl
                label={labels.scaleGroup}
                value={gantt.scale}
                options={[
                    { value: "day", label: labels.scaleDay },
                    { value: "week", label: labels.scaleWeek },
                    { value: "month", label: labels.scaleMonth },
                ]}
                onChange={gantt.setScale}
            />
        ),
        today: () => (
            <Button onClick={() => actions.reveal({ kind: "date", day: gantt.today })}>
                {labels.today}
            </Button>
        ),
        fullscreen: () => (
            <IconButton
                icon="fullscreen"
                label={labels.fullscreen}
                aria-pressed={gantt.fullscreen}
                onClick={() => gantt.setFullscreen(!gantt.fullscreen)}
            />
        ),
    }

    return (
        <div className="vox-gantt-toolbar" role="toolbar" aria-label={labels.chart}>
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
