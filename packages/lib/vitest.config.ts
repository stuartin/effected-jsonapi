import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
    resolve: {
        // Tests import the library as users do, `effected-jsonapi/<Module>`, from
        // its source: without this, the package resolves to a stale `dist`.
        alias: [{ find: /^effected-jsonapi\/(.*)$/, replacement: `${src}/$1.ts` }],
    },
    test: {
        // Type tests (`*.test-d.ts`) run under `bun run check`: Vitest's typecheck needs `tsc`, which the workspace doesn't use.
        include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    },
});
