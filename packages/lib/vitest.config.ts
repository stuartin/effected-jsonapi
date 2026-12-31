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
        include: ["src/**/*.test.ts", "test/**/*.test.ts"],
        typecheck: { enabled: true, include: ["src/**/*.test-d.ts"] },
    },
});
