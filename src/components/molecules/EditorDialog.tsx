import type { ReactNode } from "react"
import { useGantt } from "../../hooks/useGantt"
import { Button } from "../atoms/Button"
import { Dialog } from "./Dialog"

type Props = {
    title: string
    isNew: boolean
    error: string | null
    onSubmit: () => void
    onDelete?: () => void
    onClose: () => void
    children: ReactNode
}

/** バーとイベントの編集画面に共通の枠（削除・キャンセル・保存と、エラー表示）。 */
export const EditorDialog = (props: Props) => {
    const { labels } = useGantt().view
    const footer = (
        <>
            {props.onDelete && (
                <Button
                    variant="danger"
                    className="vox-gantt-dialog-delete"
                    onClick={props.onDelete}
                >
                    {labels.delete}
                </Button>
            )}
            <Button onClick={props.onClose}>{labels.cancel}</Button>
            <Button variant="primary" type="submit">
                {props.isNew ? labels.add : labels.save}
            </Button>
        </>
    )
    return (
        <Dialog
            title={props.title}
            closeLabel={labels.close}
            onClose={props.onClose}
            onSubmit={props.onSubmit}
            footer={footer}
        >
            {props.children}
            {props.error && (
                <p className="vox-gantt-error" role="alert">
                    {props.error}
                </p>
            )}
        </Dialog>
    )
}
