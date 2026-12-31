/**
 * tsc が出した型定義を、どの moduleResolution でも読める形に整える。
 * - 相対 import に拡張子を付ける（nodenext では必須）
 * - CSS の import を除き、代わりに styles.css 自体の型定義を置く
 * - CommonJS 用の写し（.d.cts）を作る。無いと、node16 の require で型エラーになる
 */
import { globSync, readFileSync, writeFileSync } from "node:fs"

for (const file of globSync("dist/**/*.d.ts")) {
    const source = readFileSync(file, "utf8")
    const next = source
        .replace(/^import "\.[^"]*\.css";\r?\n/gm, "")
        .replace(/(from |import\()"(\.{1,2}\/[^"]+?)(?:\.js)?"/g, '$1"$2.js"')
    if (next !== source) writeFileSync(file, next)
    // standalone は ESM だけなので、CommonJS 用は要らない。
    if (file.endsWith("standalone.d.ts")) continue
    const common = next.replace(/((?:from |import\()"\.{1,2}\/[^"]+)\.js"/g, '$1.cjs"')
    writeFileSync(file.replace(/\.d\.ts$/, ".d.cts"), common)
}
for (const ext of ["ts", "cts"]) writeFileSync(`dist/voxgantt.css.d.${ext}`, "export {}\n")
