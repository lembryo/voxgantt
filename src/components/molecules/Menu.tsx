import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react"
import type { MenuState } from "../../engine/state"

type Props = {
    menu: MenuState
    label: string
    /** refocus が true なら、フォーカスを図へ戻す。 */
    onClose: (refocus: boolean) => void
}

/** 画面の端に空ける幅(px)。 */
const GAP = 8

export const Menu = ({ menu, label, onClose }: Props) => {
    const ref = useRef<HTMLDivElement>(null)

    useLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        // popover にすると、親の overflow に切られず最前面に出る。
        if (!el.matches(":popover-open")) el.showPopover()
        const { width, height } = el.getBoundingClientRect()
        el.style.left = `${Math.max(GAP, Math.min(menu.x, window.innerWidth - width - GAP))}px`
        el.style.top = `${Math.max(GAP, Math.min(menu.y, window.innerHeight - height - GAP))}px`
        el.focus({ preventScroll: true })
    }, [menu])

    // メニューの外を触ったら閉じる。
    useEffect(() => {
        const onOutside = (e: Event) => {
            // Shadow DOM の中では、target が外側の要素に見える。通った道筋で調べる。
            if (!ref.current || !e.composedPath().includes(ref.current)) onClose(false)
        }
        const onBlur = () => onClose(false)
        document.addEventListener("pointerdown", onOutside, true)
        document.addEventListener("wheel", onOutside, { capture: true, passive: true })
        window.addEventListener("blur", onBlur)
        return () => {
            document.removeEventListener("pointerdown", onOutside, true)
            document.removeEventListener("wheel", onOutside, true)
            window.removeEventListener("blur", onBlur)
        }
    }, [onClose])

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation()
        const items = [
            ...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
        ]
        const index = items.findIndex((item) => item.matches(":focus"))
        const focus = (i: number) => items[(i + items.length) % items.length]?.focus()
        if (e.key === "ArrowDown") focus(index + 1)
        else if (e.key === "ArrowUp") focus(index < 0 ? -1 : index - 1)
        else if (e.key === "Home") focus(0)
        else if (e.key === "End") focus(-1)
        else if (e.key === "Escape" || e.key === "Tab") onClose(true)
        else return
        e.preventDefault()
    }

    return (
        <div
            ref={ref}
            className="vox-gantt-menu"
            popover="manual"
            role="menu"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
        >
            {menu.items.map((item) =>
                "separator" in item ? (
                    <div key={item.id} className="vox-gantt-menu-line" role="separator" />
                ) : (
                    <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        className="vox-gantt-menu-item"
                        data-danger={item.danger || undefined}
                        disabled={item.disabled}
                        onClick={() => {
                            onClose(true)
                            item.onSelect()
                        }}
                    >
                        <span>{item.label}</span>
                        {item.shortcut && <kbd>{item.shortcut}</kbd>}
                    </button>
                ),
            )}
        </div>
    )
}
