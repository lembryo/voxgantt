import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { flushSync } from "react-dom"

type Props = {
    label: string
    initial: string
    /** 受け付けたら null を返す。leaving は、欄の外へ出て終えるとき。 */
    onSubmit: (text: string, leaving?: boolean) => string | null
    /** 入力をやめる。discard は、足したばかりの行ごと取り消すとき。 */
    onCancel: (discard?: boolean) => void
    /** キー操作で終えたとき。フォーカスを図へ戻す。 */
    onDone: () => void
    /** 確定に続けて、次の行を足す。 */
    onNext: () => void
}

/** 表のマスの中の入力欄。Enter か欄の外で確定、Shift+Enter で次の行へ、Esc で取り消し。 */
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
            props.onCancel(true)
            props.onDone()
        } else if (e.key === "Enter") {
            // 押したままの繰り返しで、行がいくつも増えないようにする。
            if (e.repeat) return
            closed.current = true
            const { value } = e.currentTarget
            // 次の行を足す前に、ホストが新しいデータを戻し終えるようにする。
            const accepted = flushSync(() => props.onSubmit(value) === null)
            if (accepted) {
                props.onDone()
                if (e.shiftKey) props.onNext()
                return
            }
            closed.current = false
            setInvalid(true)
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
                if (props.onSubmit(e.currentTarget.value, true) !== null) props.onCancel()
            }}
        />
    )
}
