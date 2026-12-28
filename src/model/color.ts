export const DEFAULT_COLORS = [
    "#2f6fde",
    "#1a8f63",
    "#e0a100",
    "#d64545",
    "#7c5cd6",
    "#e2711d",
    "#1691a8",
    "#64748b",
]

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
    // 白文字とのコントラスト比が 3 を切る明るい色には、濃い文字を使う。
    return 1.05 / (luminance + 0.05) < 3 ? "#1f2328" : "#ffffff"
}
