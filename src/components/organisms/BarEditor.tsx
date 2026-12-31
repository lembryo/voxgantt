import { useState } from "react"
import { useDraft } from "../../hooks/useDraft"
import { useGantt } from "../../hooks/useGantt"
import { DEFAULT_COLORS } from "../../model/color"
import { formatDay, parseDay } from "../../model/dates"
import type { BarEditorProps, GanttBar } from "../../types"
import { Field } from "../atoms/Field"
import { ColorPicker } from "../molecules/ColorPicker"
import { EditorDialog } from "../molecules/EditorDialog"

const toProgress = (value: number): number | undefined =>
    Number.isNaN(value) ? undefined : Math.min(100, Math.max(0, value))

/** 開始日から終了日までの日数の差。測れなければ null。 */
const lengthOf = (start: string, end: string | undefined): number | null => {
    const from = parseDay(start)
    const to = parseDay(end)
    return from === null || to === null || to < from ? null : to - from
}

/** 既定の、バーの編集画面。空にした項目は「指定なし」にする。 */
export const BarEditor = ({ bar, task, isNew, onSave, onDelete, onClose }: BarEditorProps) => {
    const { view, props } = useGantt()
    const { labels } = view
    const { draft, change, error, setError } = useDraft<GanttBar>({
        ...bar,
        end: bar.end ?? bar.start,
    })
    const { milestone = false } = draft
    // 年月日は 1 つずつ入力されるので、途中の日付では測らず、終了日を決めたときの長さを覚えておく。
    const [length, setLength] = useState(() => lengthOf(draft.start, draft.end) ?? 0)

    /** 開始日が終了日を過ぎたら、同じ日数のまま終了日もずらす。 */
    const changeStart = (start: string) => {
        const day = parseDay(start)
        const end = parseDay(draft.end)
        const passed = day !== null && end !== null && day > end
        change(passed ? { start, end: formatDay(day + length) } : { start })
    }
    const changeEnd = (end: string) => {
        change({ end })
        setLength(lengthOf(draft.start, end) ?? length)
    }

    const save = () => {
        // 1 日だけのバーで終了日が省かれていたら、変えない限り省いたままにする。
        const omitEnd = bar.end === undefined && draft.end === draft.start
        const end = milestone ? draft.start : draft.end
        const message = onSave({ ...draft, end: omitEnd ? undefined : end })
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
                <Field label={milestone ? labels.fieldDate : labels.fieldStart}>
                    <input
                        type="date"
                        value={draft.start}
                        onChange={(e) => changeStart(e.target.value)}
                    />
                </Field>
                {!milestone && (
                    <Field label={labels.fieldEnd}>
                        <input
                            type="date"
                            value={draft.end}
                            min={draft.start}
                            onChange={(e) => changeEnd(e.target.value)}
                        />
                    </Field>
                )}
            </div>
            <label className="vox-gantt-check">
                <input
                    type="checkbox"
                    checked={milestone}
                    onChange={(e) => change({ milestone: e.target.checked || undefined })}
                />
                {labels.fieldMilestone}
            </label>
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
            {!milestone && (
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
                            onChange={(e) =>
                                change({ progress: toProgress(e.target.valueAsNumber) })
                            }
                        />
                    </Field>
                </div>
            )}
            <ColorPicker
                label={labels.fieldColor}
                labels={labels}
                colors={props.colors ?? DEFAULT_COLORS}
                value={draft.color}
                onChange={(color) => change({ color })}
            />
        </EditorDialog>
    )
}
