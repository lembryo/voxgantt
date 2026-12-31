import { colorName } from "../../model/color"
import type { GanttLabels } from "../../types"

type Props = {
    label: string
    labels: GanttLabels
    colors: string[]
    value: string | undefined
    onChange: (color: string | undefined) => void
}

export const ColorPicker = ({ label, labels, colors, value, onChange }: Props) => (
    <div className="vox-gantt-field">
        <span className="vox-gantt-field-label">{label}</span>
        <div className="vox-gantt-colors" role="group" aria-label={label}>
            <button
                type="button"
                className="vox-gantt-color vox-gantt-color--default"
                aria-label={labels.defaultColor}
                title={labels.defaultColor}
                aria-pressed={value === undefined}
                onClick={() => onChange(undefined)}
            />
            {colors.map((color) => (
                <button
                    key={color}
                    type="button"
                    className="vox-gantt-color"
                    style={{ background: color }}
                    aria-label={colorName(color, labels)}
                    title={colorName(color, labels)}
                    aria-pressed={value === color}
                    onClick={() => onChange(color)}
                />
            ))}
        </div>
    </div>
)
