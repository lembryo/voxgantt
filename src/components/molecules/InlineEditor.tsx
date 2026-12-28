import { useEffect, useRef, useState, type KeyboardEvent } from "react"

type Props = {
    label: string
    initial: string
    /** 受け付けられなければ理由を返す。 */
    onCommit: (text: string) => string | null
    onError: (message: string) => void
    /** refocus が true なら、キー操作を続けられるようフォーカスを図へ戻す。 */
    onClose: (refocus: boolean) => void
}

/** 表のマスの中の入力欄。Enter か欄の外で確定、Esc で取り消し。 */
export const InlineEditor = ({ label, initial, onCommit, onError, onClose }: Props) => {
    const ref = useRef<HTMLInputElement>(null)
    /** 確定した後に、欄が消えることで起きる blur を無視する。 */
    const closed = useRef(false)
    const [invalid, setInvalid] = useState(false)

    useEffect(() => {
        ref.current?.focus({ preventScroll: true })
        ref.current?.select()
    }, [])

    const close = (refocus: boolean) => {
        closed.current = true
        onClose(refocus)
    }

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        e.stopPropagation()
        // 日本語入力の変換を確定する Enter では閉じない。
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === "Escape") {
            close(true)
        } else if (e.key === "Enter") {
            const error = onCommit(e.currentTarget.value)
            setInvalid(error !== null)
            if (error === null) close(true)
            else onError(error)
        }
    }

    return (
        <input
            ref={ref}
            className="vox-gantt-inline-input"
            aria-label={label}
            aria-invalid={invalid || undefined}
            defaultValue={initial}
            onKeyDown={onKeyDown}
            onBlur={(e) => {
                if (closed.current) return
                onCommit(e.currentTarget.value)
                close(false)
            }}
        />
    )
}
