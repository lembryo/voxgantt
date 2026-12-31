/* global VoxGantt */

const { addDays, createGantt, startFromDuration, toDateString } = VoxGantt

const params = new URLSearchParams(location.search)
const today = params.get("base") ?? toDateString(new Date())
const day = (n) => addDays(today, n)

const NAMES = {
    en: {
        plan: "Planning",
        research: "Research",
        spec: "Specification",
        build: "Development",
        design: "Design",
        front: "Front end",
        back: "Back end",
        launch: "Launch",
        test: "Acceptance test",
        release: "Release",
        waiting: "Waiting for review",
        review: "Review",
        guide: "18 days",
    },
    ja: {
        plan: "企画",
        research: "調査",
        spec: "仕様の作成",
        build: "開発",
        design: "デザイン",
        front: "画面側",
        back: "サーバー側",
        launch: "公開",
        test: "受け入れ試験",
        release: "リリース",
        waiting: "確認待ち",
        review: "レビュー",
        guide: "18人日",
    },
}

const sample = (t) => ({
    tasks: [
        { id: "plan", name: t.plan },
        { id: "research", name: t.research, parentId: "plan" },
        { id: "spec", name: t.spec, parentId: "plan" },
        { id: "build", name: t.build, color: "#17855c" },
        { id: "design", name: t.design, parentId: "build" },
        { id: "front", name: t.front, parentId: "build" },
        { id: "back", name: t.back, parentId: "build", color: "#7c5cd6" },
        { id: "launch", name: t.launch },
        { id: "test", name: t.test, parentId: "launch" },
        { id: "release", name: t.release, parentId: "launch" },
    ],
    bars: [
        { id: "b1", taskId: "research", start: day(0), end: day(5), progress: 100 },
        {
            id: "b2",
            taskId: "spec",
            start: day(4),
            end: day(10),
            progress: 60,
            note: t.waiting,
        },
        { id: "b3", taskId: "design", start: day(11), end: day(16) },
        { id: "b4", taskId: "design", start: day(15), end: day(20), variant: "dashed" },
        { id: "b5", taskId: "front", start: day(17), end: day(27), progress: 10 },
        { id: "b6", taskId: "back", start: day(12), end: day(24) },
        { id: "b7", taskId: "test", start: day(28), end: day(33), color: "#e0a100" },
        {
            id: "b8",
            taskId: "release",
            start: day(35),
            end: day(35),
            milestone: true,
            label: "v1.0",
        },
    ],
    links: [
        { id: "l1", from: "b1", to: "b2" },
        { id: "l2", from: "b2", to: "b3" },
        { id: "l3", from: "b3", to: "b5" },
        { id: "l4", from: "b5", to: "b7" },
        { id: "l5", from: "b7", to: "b8" },
    ],
    events: [{ id: "e1", date: day(10), title: t.review }],
})

const large = (count) => {
    const tasks = []
    const bars = []
    for (let i = 0; i < count; i++) {
        const group = i - (i % 10)
        const child = i !== group
        tasks.push({ id: `t${i}`, name: `Task ${i + 1}`, parentId: child ? `t${group}` : null })
        if (!child) continue
        const start = (i * 7) % 60
        bars.push({ id: `b${i}`, taskId: `t${i}`, start: day(start), end: day(start + 4 + (i % 9)) })
    }
    return { tasks, bars }
}

const field = (id) => document.getElementById(id)
const locale = params.get("lang") ?? (navigator.language.startsWith("ja") ? "ja" : "en")
field("locale").value = locale === "ja" ? "ja" : "en"

const options = () => {
    const t = NAMES[field("locale").value]
    const count = Number(field("rows").value)
    document.documentElement.lang = field("locale").value
    field("docs").href = `../${field("locale").value}/`
    return {
        locale: field("locale").value,
        data: count ? large(count) : sample(t),
        guides: count
            ? undefined
            : [
                  {
                      taskId: "back",
                      start: startFromDuration(day(24), 18),
                      end: day(24),
                      label: t.guide,
                  },
              ],
    }
}

const gantt = createGantt(field("chart"), {
    ...options(),
    columns: ["name", "start", "end", "progress"],
    initialDate: today,
})

field("locale").onchange = () => gantt.setOptions(options())
field("rows").onchange = () => gantt.setOptions(options())
field("theme").onchange = (e) => gantt.setOptions({ theme: e.target.value })
field("readonly").onchange = (e) => gantt.setOptions({ readOnly: e.target.checked })
