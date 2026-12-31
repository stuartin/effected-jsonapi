import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request } from "../../utils";

const { user, post } = registry.resources;

interface ResourceObject {
    readonly type: string;
    readonly id: string;
    readonly relationships?: { readonly [name: string]: { readonly data?: unknown } };
}

interface Document {
    readonly data: ResourceObject | ReadonlyArray<ResourceObject>;
    readonly included?: ReadonlyArray<ResourceObject>;
}

const key = ({ type, id }: { readonly type: string; readonly id: string }) => `${type}:${id}`;
const primary = (body: Document) => ([] as ReadonlyArray<ResourceObject>).concat(body.data);

// Every resource identified by the linkage of a resource object in the document.
const linked = (body: Document) =>
    new Set([...primary(body), ...(body.included ?? [])].flatMap((resource) =>
        Object.values(resource.relationships ?? {}).flatMap(({ data }) =>
            ([] as Array<{ type: string; id: string }>).concat((data ?? []) as never).map(key))));

// Compound documents that include through every relationship, two levels deep.
const compound = [
    ["/users?include=posts.author", user.DocumentCollection],
    ["/posts?include=author.posts", post.DocumentCollection],
    ["/posts/2?include=author.posts", post.Document],
    // User 1 is their own friend.
    ["/users/1?include=friends.friends", user.Document],
] as const;

layer(Fixture.layer)((it) => {
    describe("#document-compound-documents", () => {
        /** {@link JsonApi.JsonApiCompoundDocument} */
        describe("JsonApiCompoundDocument", () => {
            it.effect("sends the related resources include names in included", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/posts/1?include=author", { schema: post.Document });
                    assert.deepStrictEqual((res.body as Document).included?.map(key), ["user:1"]);
                }));

            it.effect("sends no included without include", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/posts/1", { schema: post.Document });
                    assert.isFalse("included" in (res.body as object));
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.FullLinkage} */
        describe("JsonApiBehaviour.FullLinkage", () => {
            it.effect.each(compound)("identifies every included resource by linkage in %s", ([path, schema]) =>
                Effect.gen(function* () {
                    const body = (yield* request("GET", path, { schema })).body as Document;
                    const identified = linked(body);
                    assert.isNotEmpty(body.included);
                    for (const resource of body.included ?? []) assert.isTrue(identified.has(key(resource)), key(resource));
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.UniqueResourceObjects} */
        describe("JsonApiBehaviour.UniqueResourceObjects", () => {
            it.effect.each(compound)("sends one resource object per type and id in %s", ([path, schema]) =>
                Effect.gen(function* () {
                    const body = (yield* request("GET", path, { schema })).body as Document;
                    const keys = [...primary(body), ...(body.included ?? [])].map(key);
                    assert.deepStrictEqual(keys, [...new Set(keys)]);
                }));

            it.effect("leaves the primary data out of included when a relationship leads back to it", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/1?include=friends.friends", { schema: user.Document });
                    assert.deepStrictEqual((res.body as Document).included?.map(key), ["user:2", "user:3"]);
                }));
        });
    });
});
