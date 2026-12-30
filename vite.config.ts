import {resolve} from "path"
import {defineConfig} from "vite"

export default defineConfig({
    base: "./",
    resolve: {alias: {"@": resolve(__dirname, "./src")}},
    build: {target: "esnext", sourcemap: true},
    esbuild: {target: "esnext"},
    clearScreen: false,
    server: {port: 8080, host: "localhost"}
})
