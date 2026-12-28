/** 直前と同じ引数なら、直前の結果を返す。画面を描くたびに計算し直さないため。 */
export const memoLast = <A extends unknown[], R>(
    compute: (...args: A) => R,
): ((...args: A) => R) => {
    let last: { args: A; result: R } | undefined
    return (...args) => {
        const { args: known } = last ?? {}
        if (!last || args.some((arg, i) => !Object.is(arg, known?.[i]))) {
            last = { args, result: compute(...args) }
        }
        return last.result
    }
}
