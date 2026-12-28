import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"

/** サーバー側の描画では layout effect が動かないので、ブラウザでだけ使う。 */
export const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

/** つねに最新の値を指す ref。 */
export const useLatest = <T>(value: T): RefObject<T> => {
    const ref = useRef(value)
    useIsomorphicLayoutEffect(() => {
        ref.current = value
    })
    return ref
}

/** 値が渡されればそれを使い、渡されなければ自分で持つ。 */
export const useControlled = <T>(
    value: T | undefined,
    initial: T | (() => T),
    onChange?: (value: T) => void,
): [T, (value: T) => void] => {
    const [own, setOwn] = useState(initial)
    const set = (next: T) => {
        if (value === undefined) setOwn(() => next)
        onChange?.(next)
    }
    return [value === undefined ? own : value, set]
}
