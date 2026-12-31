import { assert, describe, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request } from "../../utils";

const { user, post } = registry.resources;

// The document each route of the fixture sends.
const routes: ReadonlyArray<readonly [RegExp, Schema.Top]> = [
    [/^\/openapi\.json$/, Schema.Unknown],
    [/^\/users\/[^/?]+\/posts(\?|$)/, post.DocumentCollection],
    [/^\/users\/[^/?]+\/followers(\?|$)/, user.DocumentCollection],
    [/^\/posts\/[^/?]+\/author(\?|$)/, user.Document],
    [/^\/users\/[^/?]+(\?|$)/, user.Document],
    [/^\/posts\/[^/?]+(\?|$)/, post.Document],
    [/^\/users(\?|$)/, user.DocumentCollection],
    [/^\/posts(\?|$)/, post.DocumentCollection],
];

const schemaOf = (path: string) => routes.find(([route]) => route.test(path))?.[1] ?? Schema.Never;

// Every link in a document: top-level, resource and relationship links, as
// paths. `null` links are unavailable, so not sent.
const linksOf = (body: unknown): ReadonlyArray<string> => {
    const links: Array<string> = [];
    const visit = (value: unknown, key?: string): void => {
        if (Array.isArray(value)) return value.forEach((item) => visit(item));
        if (typeof value !== "object" || value === null) return;
        for (const [name, member] of Object.entries(value)) {
            if (name === "links") {
                for (const link of Object.values(member as object)) {
                    if (typeof link === "string") links.push(link);
                    else if (link !== null) links.push((link as { href: string }).href);
                }
            } else visit(member, name);
        }
    };
    visit(body);
    return [...new Set(links)];
};

layer(Fixture.layer)((it) => {
    describe("#fetching-resources", () => {
        /** {@link JsonApi.JsonApiBehaviour.FetchableLinks} */
        describe("JsonApiBehaviour.FetchableLinks", () => {
            it.effect.each(["/users/1?include=posts", "/users?page[size]=1", "/posts?page[size]=1&include=author"])(
                "fetches every link in %s",
                (path) =>
                    Effect.gen(function* () {
                        const links = linksOf((yield* request("GET", path, { schema: schemaOf(path) })).body);
                        assert.isNotEmpty(links);
                        for (const link of links) {
                            assert.strictEqual((yield* request("GET", link, { schema: schemaOf(link) })).status, 200, link);
                        }
                    }),
            );
        });
    });

    describe("#fetching-resources-responses-404", () => {
        /** {@link JsonApi.JsonApiBehaviour.ResourceNotFound} */
        describe("JsonApiBehaviour.ResourceNotFound", () => {
            it.effect.each(["/users/unknown", "/posts/unknown", "/posts/unknown/author", "/users/unknown/posts"])(
                "responds 404 to %s",
                (path) =>
                    Effect.gen(function* () {
                        const res = yield* request("GET", path);
                        assert.strictEqual(res.status, 404);
                        assert.strictEqual((res.body as { errors: ReadonlyArray<{ status: string }> }).errors[0]?.status, "404");
                    }),
            );
        });
    });
});
