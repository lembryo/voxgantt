import type { LinkPath } from "../../core/links"
import type { GanttLink } from "../../types"

type Props = { link: GanttLink; path: LinkPath; selected: boolean }

export const LinkView = ({ link, path, selected }: Props) => (
    <g
        className={`vox-gantt-link ${link.className ?? ""}`.trimEnd()}
        data-vox-link={link.id}
        data-type={link.type ?? "finish-to-start"}
        data-selected={selected || undefined}
        style={link.color ? { color: link.color } : undefined}
    >
        {/* 細い線でも押しやすいよう、見えない太い線を重ねる。 */}
        <path className="vox-gantt-link-hit" d={path.d} />
        <path className="vox-gantt-link-line" d={path.d} />
        <path className="vox-gantt-link-head" d={path.head} />
    </g>
)
