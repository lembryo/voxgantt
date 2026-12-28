import type { BarContentProps } from "../../types"

export const BarContent = ({ label }: BarContentProps) => (
    <span className="vox-gantt-bar-label">{label}</span>
)
