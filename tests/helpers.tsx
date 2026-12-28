import { act, createRef, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { VoxGantt, type GanttData, type VoxGanttHandle, type VoxGanttProps } from "../src"

/** 2026-05-01（金）から始まる、小さな計画。 */
export const DATA: GanttData = {
    tasks: [
        { id: "plan", name: "企画" },
        { id: "research", name: "調査", parentId: "plan" },
        { id: "spec", name: "仕様", parentId: "plan" },
        { id: "build", name: "開発" },
    ],
    bars: [
        { id: "b1", taskId: "research", start: "2026-05-01", end: "2026-05-05" },
        { id: "b2", taskId: "spec", start: "2026-05-06", end: "2026-05-10" },
        { id: "b3", taskId: "build", start: "2026-05-11", end: "2026-05-20" },
    ],
    links: [{ id: "l1", from: "b1", to: "b2" }],
    events: [{ id: "e1", date: "2026-05-08", title: "レビュー" }],
}

export const COLUMN = 28
export const ROW = 36

const BASE: VoxGanttProps = {
    locale: "ja",
    startDate: "2026-05-01",
    endDate: "2026-06-30",
    today: "2026-05-07",
}

let mounted: { root: Root; container: HTMLElement }[] = []

export const cleanup = () => {
    act(() => mounted.forEach(({ root }) => root.unmount()))
    mounted.forEach(({ container }) => container.remove())
    mounted = []
}

export const mount = (element: React.ReactNode) => {
    const container = document.createElement("div")
    document.body.append(container)
    const root = createRoot(container)
    mounted.push({ root, container })
    act(() => root.render(element))
    return { container, rerender: (next: React.ReactNode) => act(() => root.render(next)) }
}

/** ホストの代わり。onChange で受け取ったデータを戻す。 */
export const renderGantt = (props: VoxGanttProps = {}) => {
    const ref = createRef<VoxGanttHandle>()
    let current = props.data ?? DATA
    const Host = (rest: VoxGanttProps) => {
        const [data, setData] = useState(props.data ?? DATA)
        return (
            <VoxGantt
                {...BASE}
                {...rest}
                ref={ref}
                data={data}
                onChange={(next, change) => {
                    current = next
                    setData(next)
                    rest.onChange?.(next, change)
                }}
            />
        )
    }
    const { container, rerender } = mount(<Host {...props} />)
    const $ = <T extends Element = HTMLElement>(selector: string) => {
        const found = container.querySelector<T>(selector)
        if (!found) throw new Error(`not found: ${selector}`)
        return found
    }
    return {
        container,
        $,
        $$: (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)],
        /** 名前（文字か aria-label）でボタンを探す。 */
        button: (name: string, scope: ParentNode = container) => {
            const all = [...scope.querySelectorAll<HTMLButtonElement>("button")]
            const label = (el: HTMLElement) => el.getAttribute("aria-label")
            const found =
                all.find((el) => label(el) === name || el.textContent === name) ??
                all.find((el) => (label(el) ?? el.textContent)?.includes(name))
            if (!found) throw new Error(`button not found: ${name}`)
            return found
        },
        data: () => current,
        bar: (id: string) => current.bars.find((bar) => bar.id === id),
        handle: () => ref.current as VoxGanttHandle,
        rerender: (next: VoxGanttProps) => rerender(<Host {...props} {...next} />),
        key: (key: string, init: KeyboardEventInit = {}) =>
            fire(
                $(".vox-gantt-scroller"),
                new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }),
            ),
    }
}

export const fire = (target: EventTarget, event: Event) =>
    act(() => void target.dispatchEvent(event))

/** act の中で待つ。削除の確認のように、非同期で進む処理の後に使う。 */
export const settle = () => act(async () => {})

const mouse = (type: string, x: number, y: number, init: MouseEventInit = {}) =>
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...init })

/** jsdom には位置が無いので、日程の左上がいつも (0, 0) になる。 */
export const pointer = (
    type: string,
    x: number,
    y: number,
    init: MouseEventInit & { pointerType?: string } = {},
) => {
    const event = mouse(type, x, y, init)
    Object.assign(event, { pointerId: 1, pointerType: init.pointerType ?? "mouse" })
    return event
}

export const click = (target: Element, x = 0, y = 0) => {
    fire(target, pointer("pointerdown", x, y))
    fire(window, pointer("pointerup", x, y))
    fire(target, mouse("click", x, y))
}
export const doubleClick = (target: Element, x = 0, y = 0) => fire(target, mouse("dblclick", x, y))
export const rightClick = (target: Element, x = 0, y = 0) =>
    fire(target, mouse("contextmenu", x, y))

type Point = [x: number, y: number]
/** from から to までドラッグする。release が false なら、まだ離さない。 */
export const drag = (
    target: Element,
    from: Point,
    to: Point,
    init: MouseEventInit & { pointerType?: string; release?: boolean } = {},
) => {
    fire(target, pointer("pointerdown", ...from, init))
    fire(window, pointer("pointermove", ...to, init))
    if (init.release !== false) fire(window, pointer("pointerup", ...to, init))
}

/** 入力欄に文字を入れる。React に気付かせるため、元の setter を使う。 */
export const type = (input: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
    setter?.call(input, text)
    fire(input, new Event("input", { bubbles: true }))
}
export const press = (target: Element, key: string) =>
    fire(target, new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))
