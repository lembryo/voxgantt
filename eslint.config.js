import reactHooks from "eslint-plugin-react-hooks"
import tseslint from "typescript-eslint"

// 書式は Prettier に任せ、ここでは誤りになりやすい書き方だけを調べる。
export default [
    { ignores: ["dist/**", "coverage/**", "docs/**"] },
    ...tseslint.configs.recommended,
    reactHooks.configs.flat.recommended,
]
