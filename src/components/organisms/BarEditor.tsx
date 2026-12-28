import { DEFAULT_COLORS } from "../../core/color"
import { useDraft } from "../../hooks/useDraft"
import { useGanttContext } from "../../state/context"
import type { BarEditorProps } from "../../types"
import { Field } from "../atoms/Field"
import { ColorPicker } from "../molecules/ColorPicker"
import { EditorDialog } from "../molecules/EditorDialog"

/** 既定の、バーの編集画面。 */
export const BarEditor = ({ bar, task, isNew, onSave, onDelete, onClose }: BarEditorProps) => {
    const { labels, props } = useGanttContext()
    const { draft, change, error, setError } = useDraft(bar)

    const save = () => {
        const message = onSave(draft.milestone ? { ...draft, end: draft.start } : draft)
        if (message === null) onClose()
        else setError(message)
    }

    return (
        <EditorDialog
            title={`${isNew ? labels.barEditorNew : labels.barEditorEdit} — ${task.name}`}
            isNew={isNew}
            error={error}
            onSubmit={save}
            onDelete={onDelete}
            onClose={onClose}
        >
            <div className="vox-gantt-field-row">
                <Field label={draft.milestone ? labels.fieldDate : labels.fieldStart}>
                    <input
                        type="date"
                        value={draft.start}
                        onChange={(e) => change({ start: e.target.value })}
                    />
                </Field>
                {!draft.milestone && (
                    <Field label={labels.fieldEnd}>
                        <input
                            type="date"
                            value={draft.end}
                            min={draft.start}
                            onChange={(e) => change({ end: e.target.value })}
                        />
                    </Field>
                )}
            </div>
            <label className="vox-gantt-check">
                <input
                    type="checkbox"
                    checked={draft.milestone ?? false}
                    onChange={(e) => change({ milestone: e.target.checked || undefined })}
                />
                {labels.fieldMilestone}
            </label>
            {/* 空の文字は「指定なし」として扱う。 */}
            <Field label={labels.fieldLabel}>
                <input
                    type="text"
                    value={draft.label ?? ""}
                    onChange={(e) => change({ label: e.target.value || undefined })}
                />
            </Field>
            <Field label={labels.fieldNote}>
                <input
                    type="text"
                    value={draft.note ?? ""}
                    onChange={(e) => change({ note: e.target.value || undefined })}
                />
            </Field>
            {!draft.milestone && (
                <div className="vox-gantt-field-row">
                    <Field label={labels.fieldVariant}>
                        <select
                            value={draft.variant ?? "solid"}
                            onChange={(e) =>
                                change({
                                    variant: e.target.value === "dashed" ? "dashed" : undefined,
                                })
                            }
                        >
                            <option value="solid">{labels.variantSolid}</option>
                            <option value="dashed">{labels.variantDashed}</option>
                        </select>
                    </Field>
                    <Field label={labels.fieldProgress}>
                        <input
                            type="number"
                            min={0}
                            max={100}
                            value={draft.progress ?? ""}
                            onChange={(e) => {
                                const value = e.target.valueAsNumber
                                change({
                                    progress: Number.isNaN(value)
                                        ? undefined
                                        : Math.min(100, Math.max(0, value)),
                                })
                            }}
                        />
                    </Field>
                </div>
            )}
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
