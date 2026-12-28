import { StrictMode, useState } from "react"
import { createRoot } from "react-dom/client"
import { toDateString, VoxGantt, type VoxGanttProps } from "../src"
import { largeData, sampleData, sampleGuides } from "./data"

/**
 * 開発用の画面。URL の ?rows=5000 で行の数、?locale=en で言語、
 * ?theme=dark で配色、?base=2026-05-11 で基準日、?readonly で閲覧専用を選べる。
 */
const query = new URLSearchParams(location.search)
const base = query.get("base") ?? toDateString(new Date())
const rows = Number(query.get("rows") ?? 0)

const App = () => {
    const [data, setData] = useState(() => (rows ? largeData(base, rows) : sampleData(base)))
    // 開発者ツールから中身を見られるようにする。
    Object.assign(window, { ganttData: data })
    return (
        <VoxGantt
            data={data}
            onChange={(next, change) => {
                console.info(change.type, change.id ?? "")
                setData(next)
            }}
            guides={rows ? undefined : sampleGuides(base)}
            initialDate={query.has("base") ? base : undefined}
            columns={["name", "start", "end", "progress"]}
            locale={query.get("locale") ?? "ja"}
            theme={(query.get("theme") ?? "system") as VoxGanttProps["theme"]}
            readOnly={query.has("readonly")}
            features={{ barMoveRow: query.has("moverow") }}
        />
    )
}

createRoot(document.getElementById("root") as HTMLElement).render(
    <StrictMode>
        <App />
    </StrictMode>,
)
