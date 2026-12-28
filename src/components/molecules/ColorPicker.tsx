type Props = {
    label: string
    defaultLabel: string
    colors: string[]
    value: string | undefined
    onChange: (color: string | undefined) => void
}

export const ColorPicker = ({ label, defaultLabel, colors, value, onChange }: Props) => (
    <div className="vox-gantt-field">
        <span className="vox-gantt-field-label">{label}</span>
        <div className="vox-gantt-colors" role="group" aria-label={label}>
            <button
                type="button"
                className="vox-gantt-color vox-gantt-color--default"
                aria-label={defaultLabel}
                title={defaultLabel}
                aria-pressed={value === undefined}
                onClick={() => onChange(undefined)}
            />
            {colors.map((color) => (
                <button
                    key={color}
                    type="button"
                    className="vox-gantt-color"
                    style={{ background: color }}
                    aria-label={color}
                    title={color}
                    aria-pressed={value === color}
                    onClick={() => onChange(color)}
                />
            ))}
        </div>
    </div>
)
