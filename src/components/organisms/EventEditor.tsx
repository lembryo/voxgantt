import { DEFAULT_COLORS } from "../../model/color"
import { useDraft } from "../../hooks/useDraft"
import { useGantt } from "../../hooks/useGantt"
import type { EventEditorProps } from "../../types"
import { Field } from "../atoms/Field"
import { ColorPicker } from "../molecules/ColorPicker"
import { EditorDialog } from "../molecules/EditorDialog"

/** 既定の、イベントの編集画面。 */
export const EventEditor = ({ event, isNew, onSave, onDelete, onClose }: EventEditorProps) => {
    const { view, props } = useGantt()
    const { labels } = view
    const { draft, change, error, setError } = useDraft(event)

    const save = () => {
        const message = onSave(draft)
        if (message === null) onClose()
        else setError(message)
    }

    return (
        <EditorDialog
            title={isNew ? labels.eventEditorNew : labels.eventEditorEdit}
            isNew={isNew}
            error={error}
            onSubmit={save}
            onDelete={onDelete}
            onClose={onClose}
        >
            <Field label={labels.fieldTitle}>
                <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => change({ title: e.target.value })}
                />
            </Field>
            <Field label={labels.fieldDate}>
                <input
                    type="date"
                    value={draft.date}
                    onChange={(e) => change({ date: e.target.value })}
                />
            </Field>
            <ColorPicker
                label={labels.fieldColor}
                defaultLabel={labels.defaultColor}
                colors={props.colors ?? DEFAULT_COLORS}
                value={draft.color}
                onChange={(color) => change({ color })}
            />
        </EditorDialog>
    )
}
