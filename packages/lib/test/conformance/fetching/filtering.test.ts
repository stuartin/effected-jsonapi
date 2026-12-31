import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { idsOf, request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

layer(Fixture.layer)((it) => {
    describe("#fetching-filtering", () => {
        /** {@link JsonApi.JsonApiQueryFilter} */
        describe("JsonApiQueryFilter", () => {
            it.effect.each([
                ["an attribute", "/users?filter[name]=Alan%20Turing", user.DocumentCollection, ["2"]],
                ["an attribute through a to-one", "/posts?filter[author.name]=Alan%20Turing", post.DocumentCollection, ["2", "3"]],
                ["an attribute through a to-many", "/users?filter[posts.title]=On%20Computable%20Numbers", user.DocumentCollection, ["2"]],
            ] as const)("filters by %s", ([, path, schema, ids]) =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(idsOf((yield* request("GET", path, { schema })).body), ids);
                }));

            it.effect.each([
                ["an unknown member", "/users?filter[bogus]=x", "filter[bogus]"],
                ["a path deeper than the filter depth", "/users?filter[posts.author.name]=x", "filter[posts.author.name]"],
                ["filter on a single resource", "/users/1?filter[name]=x", "filter[name]"],
            ] as const)("rejects %s with 400", ([, path, parameter]) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", path);
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { parameter });
                }));
        });
    });
});
