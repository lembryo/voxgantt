import { useEffect, useRef, type KeyboardEvent } from "react"
import { useIsomorphicLayoutEffect, useLatest } from "../../hooks/useControlled"
import type { MenuState } from "../../state/types"

type Props = { menu: MenuState; label: string; onClose: (refocus: boolean) => void }

const GAP = 8

export const Menu = ({ menu, label, onClose }: Props) => {
    const ref = useRef<HTMLDivElement>(null)
    const close = useLatest(onClose)

    useIsomorphicLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        // popover にすると、親の overflow に切られず最前面に出る。
        if (typeof el.showPopover === "function" && !el.matches(":popover-open")) el.showPopover()
        const { width, height } = el.getBoundingClientRect()
        el.style.left = `${Math.max(GAP, Math.min(menu.x, window.innerWidth - width - GAP))}px`
        el.style.top = `${Math.max(GAP, Math.min(menu.y, window.innerHeight - height - GAP))}px`
        el.focus({ preventScroll: true })
    }, [menu])

    useEffect(() => {
        const onOutside = (e: Event) => {
            if (!(e.target instanceof Node && ref.current?.contains(e.target))) close.current(false)
        }
        const onBlur = () => close.current(false)
        document.addEventListener("pointerdown", onOutside, true)
        document.addEventListener("wheel", onOutside, { capture: true, passive: true })
        window.addEventListener("blur", onBlur)
        return () => {
            document.removeEventListener("pointerdown", onOutside, true)
            document.removeEventListener("wheel", onOutside, true)
            window.removeEventListener("blur", onBlur)
        }
    }, [close])

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation()
        const items = [
            ...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
        ]
        const index = items.indexOf(document.activeElement as HTMLButtonElement)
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
