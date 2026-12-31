/**
 * The README's example: each `// <file>.ts` code block is a file in
 * `test/readme/`, type-checked by `bun run check`, and run here. `data.ts` is
 * the data access the README leaves to the reader.
 */
import { assert, describe, it, vi } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { readdirSync, readFileSync } from "node:fs";
import { program } from "./readme/client.ts";
import { registry } from "./readme/registry.ts";
import server from "./readme/server.ts";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf-8").replace(/\r\n/g, "\n");
const read = (file: string) => readFileSync(new URL(`./readme/${file}`, import.meta.url), "utf-8").replace(/\r\n/g, "\n");

// The README's code blocks of `language` (`""` for none), in order.
const blocks = (language: string) => {
    const found: Array<string> = [];
    let open: { readonly language: string; readonly lines: Array<string> } | undefined;
    for (const line of readme.split("\n")) {
        if (open === undefined && line.startsWith("```")) open = { language: line.slice(3), lines: [] };
        else if (open !== undefined && line === "```") {
            if (open.language === language) found.push(open.lines.join("\n") + "\n");
            open = undefined;
        } else open?.lines.push(line);
    }
    return found;
};

// The `ts` blocks that start with a `// <file>.ts` comment, by file.
const files = new Map(blocks("ts").flatMap((code) => {
    const file = /^\/\/ (\w+\.ts)\n/.exec(code)?.[1];
    return file === undefined ? [] : [[file, code] as const];
}));

// The README's own server.ts as `fetch`, for its client.ts. Bun's `fetch` type
// also has `preconnect`, which the client doesn't use, and the client only passes a URL.
const fetchServer = ((input: string | URL, init?: RequestInit) => server.fetch(new Request(String(input), init))) as typeof fetch;

// Needs Hono, which the library doesn't depend on.
const untested = ["hono.ts"];

// The JSON in a `//` comment block that starts at `// {`, e.g. a logged response.
const commentedJson = (code: string) => {
    const lines = code.split("\n");
    const start = lines.findIndex((line) => line.trim() === "// {");
    const end = lines.findIndex((line, i) => i > start && line.trim() === "// }");
    return JSON.parse(lines.slice(start, end + 1).map((line) => line.trim().replace(/^\/\/ ?/, "")).join("\n"));
};

describe("README", () => {
    it("has a file in test/readme for each of its files, equal to its code block", () => {
        const tested = [...files.keys()].filter((file) => !untested.includes(file));
        assert.sameMembers(tested, readdirSync(new URL("./readme/", import.meta.url)).filter((file) => file !== "data.ts"));
        for (const file of tested) assert.strictEqual(read(file), files.get(file), file);
    });

    it.effect("logs the response its client.ts comment shows", () =>
        Effect.gen(function* () {
            const log = vi.spyOn(console, "log").mockImplementation(() => { });
            yield* program.pipe(Effect.provideService(FetchHttpClient.Fetch, fetchServer));
            // Not the request logs of `toWebHandler`, which are strings.
            const logged = log.mock.calls.map(([value]) => value).filter((value) => typeof value === "object");
            log.mockRestore();
            assert.strictEqual(logged.length, 1);
            assert.deepStrictEqual(JSON.parse(JSON.stringify(logged[0])), commentedJson(files.get("client.ts")!));
        }));

    it("decodes the query parameters of its Notes as shown", () => {
        const [wire, decoded] = [blocks("").find((code) => code.startsWith("GET /posts"))!, blocks("ts").at(-1)!];
        const query = Object.fromEntries(new URLSearchParams(wire.replace(/^GET \/posts\s*\?/, "").replace(/\s+/g, "")));
        const expected = new Function(`return (${decoded})`)();
        // As `HttpApi` decodes a query: every value a string.
        const schema = Schema.toCodecStringTree(registry.resources.post.QueryParametersCollection as Schema.Codec<unknown, unknown>);
        assert.deepStrictEqual(Schema.decodeUnknownSync(schema)(query), expected);
    });
});
