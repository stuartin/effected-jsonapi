import { assert, describe, it, layer } from "@effect/vitest";
import { Effect, Exit, Schema } from "effect";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import * as Registry from "effected-jsonapi/Registry";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

interface Document {
    readonly included?: ReadonlyArray<{ readonly type: string; readonly id: string }>;
}

const includedOf = (body: unknown) => (body as Document).included?.map(({ type, id }) => `${type}:${id}`).sort();

layer(Fixture.layer)((it) => {
    describe("#fetching-includes", () => {
        /** {@link JsonApi.JsonApiQueryInclude} */
        describe("JsonApiQueryInclude", () => {
            it.effect("includes the resources of each comma-separated path", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/2?include=posts,posts.author", { schema: user.Document });
                    assert.deepStrictEqual(includedOf(res.body), ["post:2", "post:3"]);
                }));

            it.effect("includes each resource along a nested path", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/posts/2?include=author.posts", { schema: post.Document });
                    assert.deepStrictEqual(includedOf(res.body), ["post:3", "user:2"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.UnsupportedInclude} */
        describe("JsonApiBehaviour.UnsupportedInclude", () => {
            it.effect.each([
                ["an unknown path", "bogus"],
                ["an unknown path below a relationship", "posts.bogus"],
                ["a path through a relationship with data: false", "followers"],
                ["a path deeper than the include depth", "posts.author.posts"],
            ])("rejects %s with 400", ([, include]) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", `/users?include=${include}`);
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { parameter: "include" });
                }));

            it("rejects include on a resource that doesn't enable it", () => {
                const { resources } = Registry.make({
                    user: { model: Schema.Struct({ id: Schema.String }), queryParameters: QueryParameters.make({ fields: true }) },
                });
                const decode = Schema.decodeUnknownExit(resources.user.QueryParameters as Schema.Codec<unknown>);
                assert.isTrue(Exit.isFailure(decode({ include: "user" })));
            });
        });

        /** {@link JsonApi.JsonApiBehaviour.IncludedResources} */
        describe("JsonApiBehaviour.IncludedResources", () => {
            it.effect("sends included, empty, when include finds no related resources", () =>
                Effect.gen(function* () {
                    const one = yield* request("GET", "/users/3?include=posts", { schema: user.Document });
                    const many = yield* request("GET", "/users?include=posts&filter[name]=Grace%20Hopper", { schema: user.DocumentCollection });
                    assert.deepStrictEqual((one.body as Document).included, []);
                    assert.deepStrictEqual((many.body as Document).included, []);
                }));
        });
    });
});
