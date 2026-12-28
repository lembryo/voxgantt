type Props<T extends string> = {
    label: string
    value: T
    options: { value: T; label: string }[]
    onChange: (value: T) => void
}

export const SegmentedControl = <T extends string>({
    label,
    value,
    options,
    onChange,
}: Props<T>) => (
    <div className="vox-gantt-segmented" role="group" aria-label={label}>
        {options.map((option) => (
            <button
                key={option.value}
                type="button"
                aria-pressed={option.value === value}
                onClick={() => onChange(option.value)}
            >
                {option.label}
            </button>
        ))}
    </div>
)
