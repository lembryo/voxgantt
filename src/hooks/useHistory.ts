import { useState } from "react"
import type { GanttData } from "../types"

const LIMIT = 100

type History = { past: GanttData[]; present: GanttData | null; future: GanttData[] }

const EMPTY: History = { past: [], present: null, future: [] }

/**
 * 元に戻す・やり直すの履歴。
 * ホストが別のデータに差し替えたら（読み込み直しなど）、履歴は使わない。
 * 古いデータへ戻して、ホスト側の変更を消してしまわないため。
 */
export const useHistory = (current: GanttData) => {
    const [stored, setHistory] = useState(EMPTY)
    const history = stored.present === current ? stored : EMPTY

    return {
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        peek: (direction: "undo" | "redo"): GanttData | undefined =>
            direction === "undo" ? history.past.at(-1) : history.future.at(-1),
        record: (next: GanttData, kind: "edit" | "undo" | "redo") => {
            const { past, future } = history
            if (kind === "undo") {
                setHistory({
                    past: past.slice(0, -1),
                    present: next,
                    future: [...future, current],
                })
            } else {
                setHistory({
                    past: [...past, current].slice(-LIMIT),
                    present: next,
                    future: kind === "redo" ? future.slice(0, -1) : [],
                })
            }
        },
    }
}
