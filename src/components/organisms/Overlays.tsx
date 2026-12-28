import { useEffect } from "react"
import { useLatest } from "../../hooks/useControlled"
import type { DialogState } from "../../state/types"
import { useGanttContext } from "../../state/context"
import { Button } from "../atoms/Button"
import { Dialog } from "../molecules/Dialog"
import { Menu } from "../molecules/Menu"

const DialogSwitch = ({ dialog }: { dialog: DialogState }) => {
    const { labels, actions, components, tree, can } = useGanttContext()
    const { BarEditor, EventEditor } = components
    const close = () => actions.closeDialog()

    if (dialog.kind === "confirm") {
        return (
            <Dialog
                title={labels.delete}
                closeLabel={labels.close}
                onClose={close}
                onSubmit={() => actions.closeDialog(true)}
                footer={
                    <>
                        <Button onClick={close}>{labels.cancel}</Button>
                        <Button variant="danger" type="submit">
                            {labels.delete}
                        </Button>
                    </>
                }
            >
                <p>{dialog.message}</p>
            </Dialog>
        )
    }
    if (dialog.kind === "bar") {
        const { bar, isNew } = dialog
        const task = tree.byId.get(bar.taskId)?.task
        if (!BarEditor || !task) return null
        const remove = () => {
            close()
            void actions.deleteBar(bar.id)
        }
        return (
            <BarEditor
                bar={bar}
                task={task}
                isNew={isNew}
                onSave={(next) => actions.saveBar(next, isNew)}
                onDelete={!isNew && can("barDelete", task, bar) ? remove : undefined}
                onClose={close}
            />
        )
    }
    const { event, isNew } = dialog
    if (!EventEditor) return null
    const remove = () => {
        close()
        void actions.deleteEvent(event.id)
    }
    return (
        <EventEditor
            event={event}
            isNew={isNew}
            onSave={(next) => actions.saveEvent(next, isNew)}
            onDelete={isNew ? undefined : remove}
            onClose={close}
        />
    )
}

/** 図の上に重ねて出すもの（メニュー・編集画面・確認）。 */
export const Overlays = ({ onRefocus }: { onRefocus: () => void }) => {
    const { menu, dialog, labels, actions } = useGanttContext()
    const refocus = useLatest(onRefocus)
    const open = dialog !== null
    // 編集画面が消えてから図へフォーカスを戻し、キー操作を続けられるようにする。
    useEffect(() => {
        if (!open) return
        const back = () => refocus.current()
        return back
    }, [open, refocus])

    return (
        <>
            {menu && (
                <Menu
                    menu={menu}
                    label={labels.menu}
                    onClose={(refocus) => {
                        actions.closeMenu()
                        if (refocus) onRefocus()
                    }}
                />
            )}
            {dialog && <DialogSwitch dialog={dialog} />}
        </>
    )
}
