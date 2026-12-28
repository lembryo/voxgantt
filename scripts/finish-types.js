/**
 * tsc が出した型定義を、どの moduleResolution でも読める形に整える。
 * - 相対 import に拡張子を付ける（nodenext では必須）
 * - CSS の import を除き、代わりに styles.css 自体の型定義を置く
 */
import { globSync, readFileSync, writeFileSync } from "node:fs"

for (const file of globSync("dist/**/*.d.ts")) {
    const source = readFileSync(file, "utf8")
    const next = source
        .replace(/^import "\.[^"]*\.css";\r?\n/gm, "")
        .replace(/(from |import\()"(\.{1,2}\/[^"]+?)(?:\.js)?"/g, '$1"$2.js"')
    if (next !== source) writeFileSync(file, next)
}
writeFileSync("dist/voxgantt.css.d.ts", "export {}\n")
