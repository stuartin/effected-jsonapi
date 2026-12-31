import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { idsOf, request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

const users = (sort: string) => Effect.map(request("GET", `/users?sort=${sort}`, { schema: user.DocumentCollection }), (res) => idsOf(res.body));
const posts = (sort: string) => Effect.map(request("GET", `/posts?sort=${sort}`, { schema: post.DocumentCollection }), (res) => idsOf(res.body));

layer(Fixture.layer)((it) => {
    describe("#fetching-sorting", () => {
        /** {@link JsonApi.JsonApiQuerySort} */
        describe("JsonApiQuerySort", () => {
            it.effect("sorts by each comma-separated field", () =>
                Effect.gen(function* () {
                    // Author 2 first, then by title: "Computing…" (3) before "On…" (2).
                    assert.deepStrictEqual(yield* posts("-authorId,title"), ["3", "2", "1"]);
                }));
        });

        /** {@link JsonApi.JsonApiQuerySortField} */
        describe("JsonApiQuerySortField", () => {
            it.effect("sorts ascending, or descending with a - prefix", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(yield* users("name"), ["1", "2", "3"]);
                    assert.deepStrictEqual(yield* users("-name"), ["3", "2", "1"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.UnsupportedSort} */
        describe("JsonApiBehaviour.UnsupportedSort", () => {
            it.effect.each([
                ["an unknown field", "/users?sort=bogus"],
                ["a relationship", "/users?sort=posts"],
                ["sort on a single resource", "/users/1?sort=name"],
            ] as const)("rejects %s with 400", ([, path]) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", path);
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { parameter: "sort" });
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.SortOrder} */
        describe("JsonApiBehaviour.SortOrder", () => {
            it.effect("applies the sort fields in the order given", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(yield* posts("authorId,title"), ["1", "3", "2"]);
                    assert.deepStrictEqual(yield* posts("title,authorId"), ["3", "1", "2"]);
                }));
        });
    });
});
