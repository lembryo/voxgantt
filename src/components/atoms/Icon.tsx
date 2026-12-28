const PATHS = {
    chevron: "M6 4l4 4-4 4",
    plus: "M8 3v10M3 8h10",
    close: "M4 4l8 8M12 4l-8 8",
    more: "M8 3.5v.01M8 8v.01M8 12.5v.01",
    grip: "M6 4v.01M10 4v.01M6 8v.01M10 8v.01M6 12v.01M10 12v.01",
    undo: "M6 4L3 7l3 3M3 7h6.5a3 3 0 010 6H7",
    redo: "M10 4l3 3-3 3M13 7H6.5a3 3 0 000 6H9",
    expand: "M4 6l4 4 4-4",
    collapse: "M4 10l4-4 4 4",
    lock: "M4 7.5h8V13H4zM5.5 7.5V5.5a2.5 2.5 0 015 0v2",
    fullscreen: "M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3",
} as const

export type IconName = keyof typeof PATHS

const DOTS = new Set<IconName>(["more", "grip"])

export const Icon = ({ name }: { name: IconName }) => (
    <svg
        className="vox-gantt-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={DOTS.has(name) ? 2 : 1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
    >
        <path d={PATHS[name]} />
    </svg>
)
