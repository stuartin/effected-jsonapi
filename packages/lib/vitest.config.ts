import { defineConfig } from "vitest/config";

export default defineConfig({
    // Resolve `effected-jsonapi/<Module>` to its source, as the workspace does.
    resolve: { conditions: ["source"] },
    test: {
        include: ["src/**/*.test.ts", "test/**/*.test.ts"],
        typecheck: { enabled: true, include: ["src/**/*.test-d.ts"] },
    },
});
