import { assert, describe, it, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { makeRegistry, request } from "../../utils";

const { user, post } = registry.resources;

type UserDocument = typeof user.Document.Type;
type PostDocument = typeof post.Document.Type;

const getUser = (id: string) => Effect.map(request("GET", `/users/${id}`, { schema: user.Document }), (res) => (res.body as UserDocument).data!);
const getPost = (id: string) => Effect.map(request("GET", `/posts/${id}`, { schema: post.Document }), (res) => (res.body as PostDocument).data!);

const model = Schema.Struct({ id: Schema.String, name: Schema.String });

layer(Fixture.layer)((it) => {
    describe("#document-resource-objects", () => {
        /** {@link JsonApi.JsonApiResourceObject} */
        describe("JsonApiResourceObject", () => {
            it.effect("sends type, id, the other model fields as attributes, relationships and links", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(yield* getPost("1"), {
                        type: "post",
                        id: "1",
                        attributes: { title: "Notes on the Analytical Engine", authorId: "1" },
                        relationships: {
                            author: { data: { type: "user", id: "1" }, links: { related: "/posts/1/author" } },
                            editor: { data: { type: "user", id: "3" } },
                        },
                        links: { self: "/posts/1" },
                    });
                }));
        });
    });

    describe("#document-resource-object-identification", () => {
        /** {@link JsonApi.JsonApiId} */
        describe("JsonApiId", () => {
            it.effect("sends the id as a string", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* getUser("1")).id, "1");
                }));
        });
    });

    describe("#document-resource-object-links", () => {
        /** {@link JsonApi.JsonApiResourceLinkName} */
        describe("JsonApiResourceLinkName", () => {
            it.effect("sends the self link of each resource object, in data and included", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/posts/1?include=author", { schema: post.Document });
                    const body = res.body as PostDocument;
                    assert.deepStrictEqual(body.data!.links, { self: "/posts/1" });
                    assert.deepStrictEqual(body.included?.map((resource) => resource.links), [{ self: "/users/1" }]);
                }));
        });
    });

    describe("#document-resource-object-relationships", () => {
        /** {@link JsonApi.JsonApiRelationship} */
        describe("JsonApiRelationship", () => {
            it.effect("sends a to-one's linkage as an identifier", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual((yield* getPost("2")).relationships?.author?.data, { type: "user", id: "2" });
                }));

            it.effect("sends a to-many's linkage as an array, empty when it has no members", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* getUser("2")).relationships?.posts?.data.length, 2);
                    assert.deepStrictEqual((yield* getUser("3")).relationships?.posts?.data, []);
                }));

            it.effect("sends links and meta beside the linkage", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(Object.keys((yield* getUser("1")).relationships?.posts ?? {}), ["data", "links", "meta"]);
                }));
        });

        /** {@link JsonApi.JsonApiRelationshipLinkName} */
        describe("JsonApiRelationshipLinkName", () => {
            it.effect("sends the relationship links a relationship declares", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(Object.keys((yield* getPost("1")).relationships?.author?.links ?? {}), ["related"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.RelationshipObjectMembers} */
        describe("JsonApiBehaviour.RelationshipObjectMembers", () => {
            it.effect("sends a relationship with data: false with its links and no data", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual((yield* getUser("1")).relationships?.followers, { links: { related: "/users/1/followers" } });
                }));

            it.effect("leaves out a relationship that isn't loaded, links and all", () =>
                Effect.gen(function* () {
                    // Post 3 is included through `author.posts`, without its own `author` loaded.
                    const res = yield* request("GET", "/posts/2?include=author.posts", { schema: post.Document });
                    const included = (res.body as { readonly included: ReadonlyArray<{ readonly type: string; readonly id: string }> }).included;
                    const post3 = included.find(({ type, id }) => type === "post" && id === "3");
                    assert.isDefined(post3);
                    assert.isFalse("relationships" in post3!);
                }));

            it("rejects a relationship with data: false and neither links nor meta", () => {
                assert.throws(
                    makeRegistry({ user: { model } }, { user: (r) => ({ followers: r.many("user", { data: false }) }) }),
                    /must declare `links` or `meta`/,
                );
            });
        });
    });

    describe("#document-resource-object-related-resource-links", () => {
        /** {@link JsonApi.JsonApiBehaviour.RelatedLinks} */
        describe("JsonApiBehaviour.RelatedLinks", () => {
            it.effect("sends a related link built from the owner", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* getPost("2")).relationships?.author?.links.related, "/posts/2/author");
                }));

            it.effect("sends the related link of an empty relationship", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* getUser("3")).relationships?.posts?.links.related, "/users/3/posts");
                }));
        });
    });

    describe("#document-resource-identifier-objects", () => {
        /** {@link JsonApi.JsonApiIdentifier} */
        describe("JsonApiIdentifier", () => {
            it.effect("sends each member of the linkage as type and id only", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual((yield* getUser("2")).relationships?.posts?.data, [{ type: "post", id: "2" }, { type: "post", id: "3" }]);
                }));
        });
    });
});

describe("#document-resource-object-identification", () => {
    /** {@link JsonApi.JsonApiId} */
    describe("JsonApiId", () => {
        it.each([
            ["missing", Schema.Struct({ name: Schema.String })],
            ["optional", Schema.Struct({ id: Schema.optionalKey(Schema.String) })],
            ["not encoded as a string", Schema.Struct({ id: Schema.Number })],
        ])("rejects an id field that is %s", (_, model) => {
            assert.throws(makeRegistry({ user: { model } }), /needs a required "id" model field/);
        });

        it("accepts an id decoded from a string, and another idKey", () => {
            assert.doesNotThrow(makeRegistry({ user: { model: Schema.Struct({ id: Schema.NumberFromString }) } }));
            assert.doesNotThrow(makeRegistry({ user: { model: Schema.Struct({ slug: Schema.String }), idKey: "slug" } }));
        });
    });
});

describe("#document-resource-object-fields", () => {
    /** {@link JsonApi.JsonApiBehaviour.FieldNames} */
    describe("JsonApiBehaviour.FieldNames", () => {
        it("rejects an attribute named type", () => {
            assert.throws(makeRegistry({ user: { model: Schema.Struct({ id: Schema.String, type: Schema.String }) } }), /Invalid JSON:API field name/);
        });

        it("rejects an attribute named id when the id is another field", () => {
            assert.throws(
                makeRegistry({ user: { model: Schema.Struct({ slug: Schema.String, id: Schema.String }), idKey: "slug" } }),
                /Invalid JSON:API field name/,
            );
        });

        it("rejects a relationship named type or id", () => {
            assert.throws(makeRegistry({ user: { model } }, { user: (r) => ({ type: r.many("user") }) }), /Invalid JSON:API field name/);
            assert.throws(makeRegistry({ user: { model } }, { user: (r) => ({ id: r.many("user") }) }), /Invalid JSON:API field name/);
        });

        it("rejects a relationship named like an attribute", () => {
            assert.throws(makeRegistry({ user: { model } }, { user: (r) => ({ name: r.one("user") }) }), /Invalid JSON:API field name/);
        });
    });
});
