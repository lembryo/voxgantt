import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { defineConfig } from "vite"

const { resolve } = createRequire(import.meta.url)

/** 同梱する React のライセンス表示。最小化で消えるため、後から先頭に付ける。 */
const bundledLicense = () => {
    const file = resolve("react/package.json").replace(/package\.json$/, "LICENSE")
    return `/*!\nThis file bundles React.\n\n${readFileSync(file, "utf8").trim()}\n*/`
}

/**
 * 画面の部品だけを client に分け、"use client" を付ける。
 * 全体に付けると、日付や差分の関数をサーバー側で呼べなくなる。
 */
const output = (format: "es" | "cjs", extension: string) => ({
    format,
    entryFileNames: `[name].${extension}`,
    chunkFileNames: `[name].${extension}`,
    banner: (chunk: { name: string }) => (chunk.name === "client" ? '"use client";' : ""),
    codeSplitting: {
        groups: [
            { name: "core", test: /src[\\/](model[\\/]|labels)/, priority: 1 },
            { name: "client", test: /src[\\/](VoxGantt|components|engine|hooks)/ },
        ],
    },
})

/**
 * - `vite build`                    React から使う版。React は同梱しない
 * - `vite build --mode standalone`  React を同梱し、script タグだけで使える版
 */
export default defineConfig(({ mode }) => {
    if (mode === "standalone") {
        return {
            define: { "process.env.NODE_ENV": JSON.stringify("production") },
            build: {
                emptyOutDir: false,
                minify: true,
                lib: {
                    entry: "src/standalone.ts",
                    name: "VoxGantt",
                    formats: ["es", "iife"],
                    fileName: (format) =>
                        format === "es" ? "voxgantt.standalone.js" : "voxgantt.standalone.iife.js",
                    cssFileName: "voxgantt",
                },
                rolldownOptions: { output: { postBanner: bundledLicense() } },
            },
        }
    }
    return {
        build: {
            sourcemap: true,
            lib: {
                entry: "src/index.ts",
                cssFileName: "voxgantt",
            },
            rolldownOptions: {
                external: ["react", "react-dom", "react/jsx-runtime"],
                output: [output("es", "js"), output("cjs", "cjs")],
            },
        },
    }
})
