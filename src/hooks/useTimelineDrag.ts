import { useState, type PointerEvent } from "react"
import {
    beginGesture,
    explainRefusal,
    finishGesture,
    previewGesture,
    type GesturePreview,
    type Point,
} from "../engine/gestures"
import type { Side } from "../model/links"
import { trackPointer } from "./trackPointer"
import { useGantt } from "./useGantt"

/** 押した場所に描かれているもの。部品に付けた data-vox-* から読む。 */
export const readTarget = (target: EventTarget | null, name: string): string | undefined =>
    (target instanceof Element &&
        target.closest(`[data-vox-${name}]`)?.getAttribute(`data-vox-${name}`)) ||
    undefined

/** 日程の上での、クリックとドラッグ。どう動くかは engine/gestures が決める。 */
export const useTimelineDrag = () => {
    const { getView, actions, props, scrollerRef, headRef, tableWidth } = useGantt()
    const [preview, setPreview] = useState<GesturePreview | null>(null)

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return
        const view = getView()
        const surface = e.currentTarget
        const toPoint = (clientX: number, clientY: number): Point => {
            const box = surface.getBoundingClientRect()
            return { x: clientX - box.left, y: clientY - box.top }
        }
        const origin = toPoint(e.clientX, e.clientY)
        const barId = readTarget(e.target, "bar")
        const linkId = barId === undefined ? readTarget(e.target, "link") : undefined

        // 指では、まず触れて選び、選んだバーだけを動かせる。画面のスクロールを妨げないため。
        const { selection } = view
        const selected = selection?.type === "bar" && selection.id === barId
        const grabbed = (e.pointerType !== "touch" || selected) && linkId === undefined
        const grip = {
            barId,
            edge: readTarget(e.target, "edge") as Side | undefined,
            dot: readTarget(e.target, "dot") as Side | undefined,
            copyKey: e.ctrlKey || e.metaKey,
        }
        const gesture = grabbed ? beginGesture(view, grip, origin) : null

        const click = () => {
            const bar = barId === undefined ? undefined : view.bars.byId.get(barId)?.bar
            if (bar && view.state.linking !== null) {
                actions.finishLink(bar.id)
            } else if (bar) {
                actions.select({ type: "bar", id: bar.id })
                props.onBarClick?.(bar)
                if (view.mode === "copy") actions.copyBar(bar.id)
            } else if (linkId !== undefined) {
                actions.select({ type: "link", id: linkId })
            } else {
                const row = view.layout.at(origin.y)
                if (row) actions.select({ type: "task", id: row.node.task.id })
            }
        }

        let latest: GesturePreview | null = null
        let refused = false
        trackPointer(e, {
            scroller: scrollerRef.current,
            inset: { left: tableWidth, top: headRef.current?.offsetHeight ?? 0 },
            onMove: (clientX, clientY) => {
                if (!gesture) {
                    if (grabbed && !refused) explainRefusal(getView(), actions, grip, origin)
                    refused = true
                    return
                }
                if (!latest && barId !== undefined) actions.select({ type: "bar", id: barId })
                latest = previewGesture(
                    getView(),
                    actions,
                    gesture,
                    origin,
                    toPoint(clientX, clientY),
                )
                setPreview(latest)
            },
            onEnd: ({ moved, cancelled }) => {
                setPreview(null)
                if (cancelled) return
                if (!moved) click()
                else if (latest) finishGesture(latest, actions)
            },
        })
    }

    return { preview, onPointerDown }
}
