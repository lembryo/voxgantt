import { fill } from "../labels"
import { parseDay } from "../model/dates"
import type {
    GanttBar,
    GanttLabels,
    GanttLink,
    GanttMenuItem,
    GanttMenuTarget,
    GanttTask,
} from "../types"
import type { GanttActions } from "./actions"
import { linkTarget, taskOf, type GanttView } from "./view"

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

/** そのバーにつながる矢印を、1 本ずつ消す項目。 */
const unlinkItems = (bar: GanttBar, view: GanttView, actions: GanttActions): GanttMenuItem[] =>
    (view.data.links ?? []).flatMap((link): GanttMenuItem[] => {
        const outgoing = link.from === bar.id
        if (!outgoing && link.to !== bar.id) return []
        if (!view.can("linkDelete", linkTarget(view, link))) return []
        const other = view.bars.byId.get(outgoing ? link.to : link.from)?.bar
        if (!other) return []
        const words = [outgoing ? "→" : "←", taskOf(view, other.taskId)?.name, other.label]
        return [
            {
                id: `unlink:${link.id}`,
                label: fill(view.labels.unlink, { name: words.filter(Boolean).join(" ") }),
                danger: true,
                onSelect: () => void actions.deleteLink(link.id),
            },
        ]
    })

/** 矢印を、使えるほかの種類に変える項目。 */
const linkTypeItems = (
    link: GanttLink,
    { labels, linkTypes }: GanttView,
    actions: GanttActions,
): GanttMenuItem[] =>
    linkTypes
        .filter((type) => type !== (link.type ?? "FS"))
        .map((type) => {
            const name: keyof GanttLabels = `link${type}`
            return {
                id: `type:${type}`,
                label: fill(labels.changeLinkType, { type: labels[name] }),
                onSelect: () => actions.setLinkType(link.id, type),
            }
        })

const line = (id: string): GanttMenuItem => ({ id, separator: true })

/** 行のメニューに、出せる項目がありそうか。項目を作るより速く、行ごとに調べられる。 */
export const hasTaskMenu = (view: GanttView, task: GanttTask): boolean => {
    const { can, options, showBars } = view
    if (options.menuItems) return true
    const target = { task }
    return (
        can("taskEdit", target) ||
        can("taskAdd", target) ||
        can("taskAdd", { task: taskOf(view, task.parentId ?? undefined) }) ||
        (showBars && can("barCreate", target)) ||
        can("taskDuplicate", target) ||
        can("taskMove", target) ||
        can("taskDelete", target)
    )
}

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
                shortcut: "Shift+Enter",
                onSelect: () => actions.addTask({ targetId: id, position: "after" }),
            },
            view.showBars &&
                can("barCreate", { task }) && {
                    id: "addBar",
                    label: labels.addBar,
                    onSelect: () => actions.addBar(id),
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
            view.linkTypes.length > 0 &&
                can("linkCreate", { task, bar }) && {
                    id: "linkFrom",
                    label: labels.linkFrom,
                    onSelect: () => actions.startLink(bar.id),
                },
            ...unlinkItems(bar, view, actions),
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
        const { link } = target
        const own = linkTarget(view, link)
        return tidy([
            ...(can("linkCreate", own) ? linkTypeItems(link, view, actions) : []),
            line("line-delete"),
            can("linkDelete", own) && {
                id: "delete",
                label: labels.delete,
                shortcut: "Delete",
                danger: true,
                onSelect: () => void actions.deleteLink(link.id),
            },
        ])
    }
    if (!view.showBars) return []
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
            actions.canPaste(target.task.id, copied) && {
                id: "paste",
                label: labels.paste,
                onSelect: () => actions.pasteBar(copied, target.task.id, day),
            },
    ])
}
