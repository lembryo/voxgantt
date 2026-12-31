import type { GanttLabels } from "../types"

/** 既定の色と、その名前の文言。どの色も、上の文字とのコントラスト比が 4.5 以上になる。 */
const NAMED_COLORS = {
    "#2f6fde": "colorBlue",
    "#17855c": "colorGreen",
    "#e0a100": "colorYellow",
    "#d13d3d": "colorRed",
    "#7c5cd6": "colorPurple",
    "#e2711d": "colorOrange",
    "#12809a": "colorTeal",
    "#64748b": "colorGray",
} as const satisfies Record<string, keyof GanttLabels>

export const DEFAULT_COLORS: string[] = Object.keys(NAMED_COLORS)

/** 色の名前。既定の色でなければ、色の書き方をそのまま返す。 */
export const colorName = (color: string, labels: GanttLabels): string =>
    Object.hasOwn(NAMED_COLORS, color)
        ? labels[NAMED_COLORS[color as keyof typeof NAMED_COLORS]]
        : color

const DARK_TEXT = "#1f2328"
const DARK_TEXT_LUMINANCE = 0.0165

/**
 * 背景色の上で読める文字色。
 * #rgb / #rrggbb だけを計算し、ほかの書き方は undefined（CSS の既定色に任せる）。
 */
export const readableText = (background: string | undefined): string | undefined => {
    const hex = background && /^#([\da-f]{3}|[\da-f]{6})$/i.exec(background)?.[1]
    if (!hex) return undefined
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex
    const channel = (i: number) => {
        const value = parseInt(full.slice(i, i + 2), 16) / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }
    const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
    // 白い文字で足りなければ、白と濃い色のうち、コントラスト比の高いほうを使う。
    const white = 1.05 / (luminance + 0.05)
    const dark = (luminance + 0.05) / (DARK_TEXT_LUMINANCE + 0.05)
    return white >= 4.5 || white >= dark ? "#ffffff" : DARK_TEXT
}
