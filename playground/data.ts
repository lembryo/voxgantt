import { addDays, startFromDuration, type GanttData, type GanttGuide } from "../src"

/** 開発用の見本。日付は基準日からの日数で作る。 */
export const sampleData = (base: string): GanttData => {
    const day = (n: number) => addDays(base, n)
    return {
        tasks: [
            { id: "plan", name: "企画" },
            { id: "research", name: "市場調査", parentId: "plan" },
            { id: "spec", name: "仕様の作成", parentId: "plan" },
            { id: "build", name: "開発", color: "#1a8f63" },
            { id: "design", name: "画面デザイン", parentId: "build" },
            { id: "code", name: "実装", parentId: "build" },
            { id: "front", name: "画面側", parentId: "code" },
            { id: "back", name: "サーバー側", parentId: "code", color: "#7c5cd6" },
            { id: "launch", name: "公開" },
            { id: "test", name: "受け入れ試験", parentId: "launch" },
            { id: "release", name: "リリース", parentId: "launch" },
        ],
        bars: [
            { id: "b1", taskId: "research", start: day(-12), end: day(-6), progress: 100 },
            {
                id: "b2",
                taskId: "spec",
                start: day(-5),
                end: day(1),
                progress: 60,
                note: "確認待ち",
            },
            { id: "b3", taskId: "design", start: day(2), end: day(8), label: "ワイヤーフレーム" },
            {
                id: "b4",
                taskId: "design",
                start: day(7),
                end: day(13),
                variant: "dashed",
                label: "調整",
            },
            { id: "b5", taskId: "front", start: day(9), end: day(22), progress: 10 },
            { id: "b6", taskId: "back", start: day(4), end: day(17) },
            { id: "b7", taskId: "test", start: day(23), end: day(30), color: "#e0a100" },
            {
                id: "b8",
                taskId: "release",
                start: day(33),
                end: day(33),
                milestone: true,
                label: "v1.0",
            },
        ],
        links: [
            { id: "l1", from: "b1", to: "b2" },
            { id: "l2", from: "b2", to: "b3" },
            { id: "l3", from: "b3", to: "b5" },
            { id: "l4", from: "b6", to: "b5", type: "finish-to-finish" },
            { id: "l5", from: "b5", to: "b7" },
            { id: "l6", from: "b7", to: "b8" },
        ],
        events: [
            { id: "e1", date: day(1), title: "中間報告" },
            { id: "e2", date: day(15), title: "レビュー", color: "#1a8f63" },
            { id: "e3", date: day(15), title: "懇親会" },
        ],
    }
}

export const sampleGuides = (base: string): GanttGuide[] => {
    const end = addDays(base, 17)
    return [
        {
            taskId: "back",
            start: startFromDuration(end, 18),
            end,
            label: "18人日",
        },
    ]
}

/** 量を確かめるための見本。 */
export const largeData = (base: string, count: number): GanttData => {
    const tasks: GanttData["tasks"] = []
    const bars: GanttData["bars"] = []
    const links: NonNullable<GanttData["links"]> = []
    for (let i = 0; i < count; i++) {
        const group = i - (i % 10)
        tasks.push({
            id: `t${i}`,
            name: `項目 ${i + 1}`,
            parentId: i === group ? null : `t${group}`,
        })
        if (i === group) continue
        const start = (i * 7) % 300
        bars.push({
            id: `b${i}`,
            taskId: `t${i}`,
            start: addDays(base, start),
            end: addDays(base, start + 5 + (i % 9)),
        })
        if (i % 10 > 1) links.push({ id: `l${i}`, from: `b${i - 1}`, to: `b${i}` })
    }
    return { tasks, bars, links }
}
