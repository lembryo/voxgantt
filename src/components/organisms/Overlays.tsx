import { useCallback, useEffect } from "react"
import type { Dialog as DialogState } from "../../engine/state"
import { taskOf } from "../../engine/view"
import { useGantt } from "../../hooks/useGantt"
import { Button } from "../atoms/Button"
import { Dialog } from "../molecules/Dialog"
import { Menu } from "../molecules/Menu"
import { BarEditor } from "./BarEditor"
import { EventEditor } from "./EventEditor"

const Editor = ({ dialog }: { dialog: DialogState }) => {
    const { view, actions, props } = useGantt()
    const close = actions.closeDialog

    if (dialog.type === "bar") {
        const { bar, isNew } = dialog
        const task = taskOf(view, bar.taskId) ?? dialog.task
        const Component = props.components?.BarEditor ?? BarEditor
        const deletable = !isNew && view.can("barDelete", { task, bar })
        const remove = async () => {
            if (await actions.deleteBar(bar.id)) close()
        }
        return (
            <Component
                bar={bar}
                task={task}
                isNew={isNew}
                onSave={(next) => actions.saveBar(next, isNew)}
                onDelete={deletable ? () => void remove() : undefined}
                onClose={close}
            />
        )
    }
    const { event, isNew } = dialog
    const Component = props.components?.EventEditor ?? EventEditor
    const deletable = !isNew && view.can("eventEdit", { event })
    const remove = async () => {
        if (await actions.deleteEvent(event.id)) close()
    }
    return (
        <Component
            event={event}
            isNew={isNew}
            onSave={(next) => actions.saveEvent(next, isNew)}
            onDelete={deletable ? () => void remove() : undefined}
            onClose={close}
        />
    )
}

const Confirm = () => {
    const { labels, state } = useGantt().view
    const { confirm } = state
    if (!confirm) return null
    return (
        <Dialog
            title={labels.delete}
            closeLabel={labels.close}
            onClose={() => confirm.answer(false)}
            onSubmit={() => confirm.answer(true)}
            footer={
                <>
                    <Button onClick={() => confirm.answer(false)}>{labels.cancel}</Button>
                    <Button variant="danger" type="submit">
                        {labels.delete}
                    </Button>
                </>
            }
        >
            <p>{confirm.message}</p>
        </Dialog>
    )
}

/** 図の上に重ねて出すもの（メニュー・編集画面・削除の確認）。 */
export const Overlays = () => {
    const { view, actions, refocus } = useGantt()
    const { menu, dialog, confirm } = view.state
    const { closeMenu } = actions

    // 編集画面や確認が閉じたら図へフォーカスを戻し、キー操作を続けられるようにする。
    const open = dialog !== null || confirm !== null
    useEffect(() => (open ? refocus : undefined), [open, refocus])

    const onMenuClose = useCallback(
        (back: boolean) => {
            closeMenu()
            if (back) refocus()
        },
        [closeMenu, refocus],
    )

    return (
        <>
            {menu && <Menu menu={menu} label={view.labels.menu} onClose={onMenuClose} />}
            {dialog && <Editor dialog={dialog} />}
            <Confirm />
        </>
    )
}
