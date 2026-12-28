import { useEffect, useRef, useState, type KeyboardEvent } from "react"

type Props = {
    label: string
    initial: string
    /** 受け付けられなければ理由を返す。 */
    onSubmit: (text: string) => string | null
    onCancel: () => void
    onError: (message: string) => void
    /** キー操作で終えたとき。フォーカスを図へ戻す。 */
    onDone: () => void
}

/** 表のマスの中の入力欄。Enter か欄の外で確定、Esc で取り消し。 */
export const InlineEditor = (props: Props) => {
    const ref = useRef<HTMLInputElement>(null)
    /** 終えた後に、欄が消えることで起きる blur を無視する。 */
    const closed = useRef(false)
    const [invalid, setInvalid] = useState(false)

    useEffect(() => {
        closed.current = false
        ref.current?.focus({ preventScroll: true })
        ref.current?.select()
    }, [])

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        e.stopPropagation()
        // 日本語入力の変換を確定する Enter では終えない。
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === "Escape") {
            closed.current = true
            props.onCancel()
            props.onDone()
        } else if (e.key === "Enter") {
            closed.current = true
            const error = props.onSubmit(e.currentTarget.value)
            if (error === null) {
                props.onDone()
                return
            }
            closed.current = false
            setInvalid(true)
            if (error) props.onError(error)
        }
    }

    return (
        <input
            ref={ref}
            className="vox-gantt-inline-input"
            aria-label={props.label}
            aria-invalid={invalid || undefined}
            defaultValue={props.initial}
            onKeyDown={onKeyDown}
            onBlur={(e) => {
                if (closed.current) return
                closed.current = true
                // 受け付けられない値なら、元の値に戻して終える。
                if (props.onSubmit(e.currentTarget.value) !== null) props.onCancel()
            }}
        />
    )
}
