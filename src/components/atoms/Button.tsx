import type { ComponentProps } from "react"
import { Icon, type IconName } from "./Icon"

type ButtonProps = ComponentProps<"button"> & {
    variant?: "default" | "primary" | "danger" | "ghost"
    icon?: IconName
}

export const Button = ({
    variant = "default",
    icon,
    className = "",
    children,
    ...rest
}: ButtonProps) => (
    <button
        type="button"
        {...rest}
        className={`vox-gantt-button vox-gantt-button--${variant} ${className}`.trimEnd()}
    >
        {icon && <Icon name={icon} />}
        {children}
    </button>
)

/** 絵だけのボタン。label が読み上げと吹き出しに使われる。 */
export const IconButton = ({ label, ...rest }: ButtonProps & { label: string; icon: IconName }) => (
    <Button variant="ghost" aria-label={label} title={label} {...rest} />
)
