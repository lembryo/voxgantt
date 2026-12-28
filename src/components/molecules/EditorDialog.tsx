import type { ReactNode } from "react"
import { useGanttContext } from "../../state/context"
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

/** バーと行事の編集画面に共通の枠（削除・キャンセル・保存と、エラー表示）。 */
export const EditorDialog = (props: Props) => {
    const { labels } = useGanttContext()
    return (
        <Dialog
            title={props.title}
            closeLabel={labels.close}
            onClose={props.onClose}
            onSubmit={props.onSubmit}
            footer={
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
            }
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
