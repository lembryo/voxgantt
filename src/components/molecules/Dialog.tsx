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

/**
 * ブラウザ標準の dialog 要素を使う。
 * フォーカスの囲い込み、Esc、最前面への表示をブラウザに任せられる。
 */
export const Dialog = ({ title, closeLabel, onClose, onSubmit, children, footer }: Props) => {
    const ref = useRef<HTMLDialogElement>(null)
    const titleId = useId()

    useEffect(() => {
        const dialog = ref.current
        if (!dialog || dialog.open) return
        if (typeof dialog.showModal === "function") dialog.showModal()
        else dialog.setAttribute("open", "")
        // 閉じるボタンではなく、最初の入力欄（無ければ決定ボタン）から始める。
        const first =
            dialog.querySelector<HTMLElement>(
                ".vox-gantt-dialog-body :is(input, select, textarea)",
            ) ?? dialog.querySelector<HTMLElement>("[type=submit]")
        first?.focus()
        return () => {
            if (typeof dialog.close === "function") dialog.close()
        }
    }, [])

    const submit = (e: FormEvent) => {
        e.preventDefault()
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
