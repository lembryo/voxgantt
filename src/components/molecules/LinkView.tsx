import type { LinkPath } from "../../model/links"
import type { GanttLink } from "../../types"

type Props = { link: GanttLink; path: LinkPath; selected: boolean }

export const LinkView = ({ link, path, selected }: Props) => (
    <g
        className={`vox-gantt-link ${link.className ?? ""}`.trimEnd()}
        data-vox-link={link.id}
        data-type={link.type ?? "FS"}
        data-selected={selected || undefined}
        style={link.color ? { color: link.color } : undefined}
    >
        {/* 細い線でも押しやすいよう、見えない太い線を重ねる。 */}
        <path className="vox-gantt-link-hit" d={path.line} />
        <path className="vox-gantt-link-line" d={path.line} />
        <path className="vox-gantt-link-head" d={path.head} />
    </g>
)

/** 引いている最中の矢印。 */
export const LinkPreview = ({ path, blocked }: { path: LinkPath; blocked: boolean }) => (
    <g className="vox-gantt-link vox-gantt-link--preview" data-blocked={blocked || undefined}>
        <path className="vox-gantt-link-line" d={path.line} />
        <path className="vox-gantt-link-head" d={path.head} />
    </g>
)
