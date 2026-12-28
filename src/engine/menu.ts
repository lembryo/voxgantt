import { parseDay } from "../model/dates"
import type { GanttMenuItem, GanttMenuTarget } from "../types"
import type { GanttActions } from "./actions"
import { taskOf, type GanttView } from "./view"

type Entry = GanttMenuItem | false | null | undefined | ""

/** 使えない項目を除き、続いたり端に来たりした区切り線を取る。 */
const tidy = (entries: Entry[]): GanttMenuItem[] => {
    const items = entries.filter((entry): entry is GanttMenuItem => Boolean(entry))
    return items.filter((item, i) => {
        if (!("separator" in item)) return true
        const next = items[i + 1]
        return i > 0 && next !== undefined && !("separator" in next)
    })
}

const line = (id: string): GanttMenuItem => ({ id, separator: true })

/** 右クリックと「⋮」で出す、既定の項目。 */
export const defaultMenuItems = (
    target: GanttMenuTarget,
    view: GanttView,
    actions: GanttActions,
): GanttMenuItem[] => {
    const { labels, can } = view
    if (target.type === "task") {
        const { task } = target
        const { id } = task
        const move = (
            step: "up" | "down" | "indent" | "outdent",
            label: string,
            shortcut: string,
        ): Entry =>
            can("taskMove", { task }) && {
                id: step,
                label,
                shortcut,
                disabled: !actions.stepOf(id, step),
                onSelect: () => actions.stepTask(id, step),
            }
        return tidy([
            can("taskEdit", { task }) && {
                id: "rename",
                label: labels.rename,
                shortcut: "F2",
                onSelect: () => actions.startEditing(id),
            },
            can("taskAdd", { task }) && {
                id: "addChild",
                label: labels.addChild,
                onSelect: () => actions.addTask({ targetId: id, position: "inside" }),
            },
            can("taskAdd", { task: taskOf(view, task.parentId ?? undefined) }) && {
                id: "insertBelow",
                label: labels.insertBelow,
                onSelect: () => actions.addTask({ targetId: id, position: "after" }),
            },
            can("taskDuplicate", { task }) && {
                id: "duplicate",
                label: labels.duplicate,
                onSelect: () => actions.duplicateTask(id),
            },
            line("line-move"),
            move("up", labels.moveUp, "Alt+↑"),
            move("down", labels.moveDown, "Alt+↓"),
            move("indent", labels.indent, "Alt+→"),
            move("outdent", labels.outdent, "Alt+←"),
            line("line-delete"),
            can("taskDelete", { task }) && {
                id: "delete",
                label: labels.delete,
                shortcut: "Delete",
                danger: true,
                disabled: !actions.canDeleteTask(id),
                onSelect: () => void actions.deleteTask(id),
            },
        ])
    }
    if (target.type === "bar") {
        const { bar, task } = target
        return tidy([
            view.options.components?.BarEditor !== null &&
                can("barEdit", { task, bar }) && {
                    id: "edit",
                    label: labels.edit,
                    shortcut: "Enter",
                    onSelect: () => actions.openBar(bar.id),
                },
            can("barCopy", { task, bar }) && {
                id: "copy",
                label: labels.copy,
                shortcut: "Ctrl+C",
                onSelect: () => actions.copyBar(bar.id),
            },
            line("line-delete"),
            can("barDelete", { task, bar }) && {
                id: "delete",
                label: labels.delete,
                shortcut: "Delete",
                danger: true,
                onSelect: () => void actions.deleteBar(bar.id),
            },
        ])
    }
    if (target.type === "link") {
        return tidy([
            can("linkDelete") && {
                id: "delete",
                label: labels.delete,
                shortcut: "Delete",
                danger: true,
                onSelect: () => void actions.deleteLink(target.link.id),
            },
        ])
    }
    const day = parseDay(target.date) as number
    const { copied } = view.state
    const column = view.timeline.columnAt(view.timeline.xOf(day))
    return tidy([
        can("barCreate", { task: target.task }) && {
            id: "addBar",
            label: labels.addBar,
            onSelect: () =>
                actions.createBar(target.task.id, { start: column.start, end: column.end }),
        },
        copied &&
            actions.canPaste(target.task.id) && {
                id: "paste",
                label: labels.paste,
                onSelect: () => actions.pasteBar(copied, target.task.id, day),
            },
    ])
}
