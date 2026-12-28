import type { ReactNode } from "react"

/** 見出し付きの入力欄。 */
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
    <label className="vox-gantt-field">
        <span className="vox-gantt-field-label">{label}</span>
        {children}
    </label>
)
