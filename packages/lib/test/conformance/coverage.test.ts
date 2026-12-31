/**
 * Every `JsonApi` symbol whose JSDoc links to a jsonapi.org anchor has a
 * conformance block under that anchor, and every block links only symbols
 * whose JSDoc names its anchor. See `.docs/agents/test-guidance.md`.
 */
import { assert, describe, it } from "@effect/vitest";
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

// "anchor symbol" pairs from the JSDoc of each export in `JsonApi.ts`. Inside
// `namespace JsonApiBehaviour`, symbols are named `JsonApiBehaviour.<Name>`.
const specPairs = (): Set<string> => {
    const pairs = new Set<string>();
    let namespace = "";
    let anchors: Array<string> = [];
    for (const line of read("../../src/JsonApi.ts").split("\n")) {
        const ns = line.match(/^export declare namespace (\w+)/);
        if (ns) {
            namespace = `${ns[1]}.`;
            anchors = [];
            continue;
        }
        if (line.startsWith("}")) namespace = "";
        anchors.push(...Array.from(line.matchAll(/jsonapi\.org\/format\/#([\w-]+)/g), (m) => m[1]!));
        const symbol = line.match(/^\s*export (?:declare )?(?:interface|const|type|function) (\w+)/);
        if (symbol) {
            for (const anchor of anchors) pairs.add(`${anchor} ${namespace}${symbol[1]}`);
            anchors = [];
        }
    }
    return pairs;
};

// "anchor symbol" pairs from the `{@link JsonApi.<symbol>}` links inside each
// `describe("#<anchor>")` block of the conformance files.
const testPairs = (): Set<string> => {
    const pairs = new Set<string>();
    const files = globSync("**/*.test.ts", { cwd: fileURLToPath(new URL(".", import.meta.url)) });
    for (const file of files) {
        const blocks = read(`./${file.replaceAll("\\", "/")}`).split(/describe\("#/).slice(1);
        for (const block of blocks) {
            const anchor = block.slice(0, block.indexOf('"'));
            for (const link of block.matchAll(/\{@link JsonApi\.([\w.]+)\}/g)) pairs.add(`${anchor} ${link[1]}`);
        }
    }
    return pairs;
};

const spec = specPairs();
const tests = testPairs();

describe("conformance coverage", () => {
    it.each([...spec].sort())("%s has a conformance block", (pair) => {
        assert.isTrue(tests.has(pair), `add a block for ${pair.replace(" ", " → ")}`);
    });

    it("links each block only to symbols linked to its anchor", () => {
        assert.deepStrictEqual([...tests].filter((pair) => !spec.has(pair)), []);
    });
});
