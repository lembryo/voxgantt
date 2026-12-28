import { useState } from "react"

/** 編集画面の書きかけの値と、保存を断られた理由。 */
export const useDraft = <T extends object>(initial: T) => {
    const [draft, setDraft] = useState(initial)
    const [error, setError] = useState<string | null>(null)
    return {
        draft,
        error,
        setError,
        change: (patch: Partial<T>) => {
            setDraft((current) => ({ ...current, ...patch }))
            setError(null)
        },
    }
}
