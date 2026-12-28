import { createContext, use } from "react"
import type { Gantt } from "./useGantt"

export const GanttContext = createContext<Gantt | null>(null)

export const useGanttContext = (): Gantt => {
    const gantt = use(GanttContext)
    if (!gantt) throw new Error("GanttContext is missing")
    return gantt
}
