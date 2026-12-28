import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react"
import { IconButton } from "../atoms/Button"

type Props = {
    title: string
    closeLabel: string
    onClose: () => void
    onSubmit: () => void
    children: ReactNode
    footer: ReactNode
}

const FIELDS = ".vox-gantt-dialog-body :is(input, select, textarea)"

/**
 * ブラウザ標準の dialog 要素を使う。
 * フォーカスの囲い込み、Esc、最前面への表示をブラウザに任せられる。
 */
export const Dialog = ({ title, closeLabel, onClose, onSubmit, children, footer }: Props) => {
    const ref = useRef<HTMLDialogElement>(null)
    const titleId = useId()

    useEffect(() => {
        const dialog = ref.current
        if (!dialog) return
        dialog.showModal()
        // 閉じるボタンではなく、最初の入力欄（無ければ決定ボタン）から始める。
        const first =
            dialog.querySelector<HTMLElement>(FIELDS) ??
            dialog.querySelector<HTMLElement>("[type=submit]")
        first?.focus()
        return () => dialog.close()
    }, [])

    const submit = (e: FormEvent) => {
        e.preventDefault()
        // ホストのフォームの中に置かれていても、そちらを送信させない。
        e.stopPropagation()
        onSubmit()
    }

    return (
        <dialog
            ref={ref}
            className="vox-gantt-dialog"
            aria-labelledby={titleId}
            onCancel={(e) => {
                e.preventDefault()
                onClose()
            }}
            // 図のキー操作に、入力中のキーを渡さない。
            onKeyDown={(e) => e.stopPropagation()}
        >
            <form onSubmit={submit} noValidate>
                <header className="vox-gantt-dialog-header">
                    <h2 id={titleId}>{title}</h2>
                    <IconButton icon="close" label={closeLabel} onClick={onClose} />
                </header>
                <div className="vox-gantt-dialog-body">{children}</div>
                <footer className="vox-gantt-dialog-footer">{footer}</footer>
            </form>
        </dialog>
    )
}
