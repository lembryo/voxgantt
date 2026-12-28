# voxgantt

An interactive Gantt chart for React 19. Give it plain data; it gives you back new data on every edit.

![voxgantt showing nested tasks, bars, links and events](https://lembryo.github.io/voxgantt/screenshot.png)

[Documentation](https://lembryo.github.io/voxgantt/en/) ・ [日本語ドキュメント](https://lembryo.github.io/voxgantt/ja/) ・ [Live demo](https://lembryo.github.io/voxgantt/demo/)

- Tasks nested to any depth, several bars per row, milestones, progress, dependency links, dated events
- Drag to create, move, resize, copy and link. Keyboard, touch, undo and redo included
- Day, week and month scales, holidays, per-row days off, Japanese and English UI
- Restyle with CSS variables. Turn each operation on or off, or replace the editors with your own
- Draws only what is on screen, so thousands of rows stay usable
- No runtime dependencies besides React. A standalone build works in pages without React

## Install

```sh
npm install @lembryo/voxgantt
```

React 19 or later is required. The styles use `light-dark()`: Chrome 123, Edge 123, Firefox 120, Safari 17.5 or later.

## Quick start

```tsx
import { useState } from "react"
import { VoxGantt, type GanttData } from "@lembryo/voxgantt"
import "@lembryo/voxgantt/styles.css"

const initial: GanttData = {
    tasks: [
        { id: "design", name: "Design" },
        { id: "ui", name: "UI", parentId: "design" },
        { id: "build", name: "Build" },
    ],
    bars: [
        { id: "b1", taskId: "ui", start: "2026-05-01", end: "2026-05-08" },
        { id: "b2", taskId: "build", start: "2026-05-11", end: "2026-05-22", progress: 20 },
    ],
    links: [{ id: "l1", from: "b1", to: "b2" }],
}

export const App = () => {
    const [data, setData] = useState(initial)
    return (
        <div style={{ height: 480 }}>
            <VoxGantt data={data} onChange={setData} />
        </div>
    )
}
```

The chart fills its parent, so **give the parent a height**. Dates are `"YYYY-MM-DD"` strings, and `end` is included in the period.

## Saving only what changed

```tsx
import type { GanttChange, GanttData } from "@lembryo/voxgantt"

const handleChange = (next: GanttData, change: GanttChange) => {
    setData(next)
    const { added, updated, removed } = change.diff.bars // tasks, links and events too
    save(added, updated, removed)
}
```

## Styling

```css
.my-gantt {
    --vox-color-accent: #b5476b;
    --vox-color-bar: #b5476b;
    --vox-radius: 10px;
}
```

```tsx
<VoxGantt className="my-gantt" theme="light" data={data} onChange={setData} />
```

## Without React

```html
<link rel="stylesheet" href="https://unpkg.com/@lembryo/voxgantt/dist/voxgantt.css" />
<div id="chart" style="height: 480px"></div>
<script src="https://unpkg.com/@lembryo/voxgantt"></script>
<script>
    const gantt = VoxGantt.createGantt(document.getElementById("chart"), {
        data: { tasks: [], bars: [] },
        onChange: (next, change) => console.log(change.type, next),
    })
</script>
```

See the [documentation](https://lembryo.github.io/voxgantt/en/) for every prop, the ref handle, columns, menus and custom editors.

## Development

```sh
npm install
npm run dev      # rebuild dist on every change
npm run verify   # lint, types, tests, build
```

## License

[MIT](LICENSE)
