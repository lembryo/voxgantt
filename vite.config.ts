import { readFileSync } from "node:fs"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

/** 同梱する React のライセンス表示。最小化で消えるため、後から先頭に付ける。 */
const bundledLicense = () =>
    `/*!\nThis file bundles React.\n\n${readFileSync("node_modules/react/LICENSE", "utf8").trim()}\n*/`

/**
 * - `vite`                          playground/ を開く
 * - `vite build`                    React から使う版。React は同梱しない
 * - `vite build --mode standalone`  React を同梱し、script タグだけで使える版
 */
export default defineConfig(({ command, mode }) => {
    if (command === "serve") return { root: "playground", plugins: [react()] }
    if (mode === "standalone") {
        return {
            plugins: [react()],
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
        plugins: [react()],
        build: {
            sourcemap: true,
            lib: {
                entry: "src/index.ts",
                formats: ["es", "cjs"],
                fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
                cssFileName: "voxgantt",
            },
            rolldownOptions: {
                external: ["react", "react-dom", "react/jsx-runtime"],
            },
        },
    }
})
