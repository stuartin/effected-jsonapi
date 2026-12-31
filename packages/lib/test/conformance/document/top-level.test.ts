import { assert, describe, it, layer } from "@effect/vitest";
import { Effect, Exit, Schema } from "effect";
import * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { makeRegistry, request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

type UserDocument = typeof user.Document.Type;
type UserCollection = typeof user.DocumentCollection.Type;

const model = Schema.Struct({ id: Schema.String, name: Schema.String });

layer(Fixture.layer)((it) => {
    describe("#document-top-level", () => {
        /** {@link JsonApi.JsonApiDocument} */
        describe("JsonApiDocument", () => {
            it.effect("reads a request document's primary data from data", () =>
                Effect.gen(function* () {
                    const res = yield* request("POST", "/users", {
                        body: { data: { type: "user", attributes: { name: "Grace", email: "grace@example.com" } } },
                        schema: user.Document,
                    });
                    assert.strictEqual(res.status, 201);
                }));

            it.effect("rejects a request document without data with 400 at /data", () =>
                Effect.gen(function* () {
                    const res = yield* request("POST", "/users", { body: {} });
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { pointer: "/data" });
                }));

            it.effect("sends data: null for an empty to-one, with included empty when include is sent", () =>
                Effect.gen(function* () {
                    const empty = (yield* request("GET", "/posts/2/editor", { schema: user.Document })).body as UserDocument;
                    const included = (yield* request("GET", "/posts/2/editor?include=posts", { schema: user.Document })).body as UserDocument;
                    assert.isNull(empty.data);
                    assert.isFalse("included" in empty);
                    assert.isNull(included.data);
                    assert.deepStrictEqual((included as { readonly included?: unknown }).included, []);
                }));
        });

        /** {@link JsonApi.JsonApiCompoundDocument} */
        describe("JsonApiCompoundDocument", () => {
            it.effect("sends data, jsonapi and links at the top level", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/1", { schema: user.Document });
                    assert.deepStrictEqual(Object.keys(res.body as object).sort(), ["data", "jsonapi", "links"]);
                }));

            it.effect("sends a collection's data as an array", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users", { schema: user.DocumentCollection });
                    assert.isTrue(Array.isArray((res.body as UserCollection).data));
                }));
        });

        /** {@link JsonApi.JsonApiErrorDocument} */
        describe("JsonApiErrorDocument", () => {
            it.effect("sends errors without data", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/unknown");
                    assert.strictEqual(res.status, 404);
                    assert.deepStrictEqual(Object.keys(res.body as object), ["errors"]);
                }));
        });

        /** {@link JsonApi.JsonApiDocumentLinkName} */
        describe("JsonApiDocumentLinkName", () => {
            it.effect("sends the document links a type declares", () =>
                Effect.gen(function* () {
                    const users = yield* request("GET", "/users/1", { schema: user.Document });
                    assert.deepStrictEqual(Object.keys((users.body as UserDocument).links), ["self", "describedby"]);
                    const posts = yield* request("GET", "/posts/1", { schema: post.Document });
                    assert.deepStrictEqual(Object.keys((posts.body as typeof post.Document.Type).links), ["self"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.TopLevelLinks} */
        describe("JsonApiBehaviour.TopLevelLinks", () => {
            it.effect("sends only the document links and the pagination links", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users", { schema: user.DocumentCollection });
                    assert.deepStrictEqual(Object.keys((res.body as UserCollection).links), ["self", "describedby", "first", "last", "prev", "next"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.TopLevelSelf} */
        describe("JsonApiBehaviour.TopLevelSelf", () => {
            it.effect.each([
                "/users/1?include=posts&fields[user]=name,posts",
                "/users?include=posts.author&fields[post]=title&page[number]=2&page[size]=1",
            ])("repeats every query parameter of %s", (path) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", path, { schema: path.includes("page") ? user.DocumentCollection : user.Document });
                    assert.strictEqual((res.body as UserDocument).links.self, path);
                }));
        });
    });

    describe("#document-jsonapi-object", () => {
        /** {@link JsonApi.JsonApiObject} */
        describe("JsonApiObject", () => {
            it.effect("sends the registry's jsonapi object in every document", () =>
                Effect.gen(function* () {
                    const one = yield* request("GET", "/users/1", { schema: user.Document });
                    const many = yield* request("GET", "/posts", { schema: post.DocumentCollection });
                    assert.deepStrictEqual((one.body as UserDocument).jsonapi, { version: "1.1" });
                    assert.deepStrictEqual((many.body as typeof post.DocumentCollection.Type).jsonapi, { version: "1.1" });
                }));
        });
    });

    describe("#document-meta", () => {
        /** {@link JsonApi.JsonApiMeta} */
        describe("JsonApiMeta", () => {
            it.effect("sends the meta a relationship declares", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/2", { schema: user.Document });
                    assert.deepStrictEqual((res.body as UserDocument).data!.relationships?.posts?.meta, { count: 2 });
                }));
        });
    });

    describe("#document-links", () => {
        /** {@link JsonApi.JsonApiLink} */
        describe("JsonApiLink", () => {
            it.effect("sends a link as a string or a link object", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/1", { schema: user.Document });
                    const body = res.body as UserDocument;
                    assert.strictEqual(body.data!.links.self, "/users/1");
                    assert.deepStrictEqual(body.links.describedby, { href: "/openapi.json", type: "application/vnd.oai.openapi+json" });
                }));

            it("rejects a link object without href", () => {
                assert.isTrue(Exit.isFailure(Schema.decodeUnknownExit(JsonApi.JsonApiLink)({ title: "Users" })));
                assert.isTrue(Exit.isSuccess(Schema.decodeUnknownExit(JsonApi.JsonApiLink)({ href: "/users", title: "Users" })));
            });
        });

        /** {@link JsonApi.JsonApiLinks} */
        describe("JsonApiLinks", () => {
            it.effect("sends each declared link, null when unavailable", () =>
                Effect.gen(function* () {
                    const available = yield* request("GET", "/users/1", { schema: user.Document });
                    const unavailable = yield* request("GET", "/users/3", { schema: user.Document });
                    assert.deepStrictEqual((available.body as UserDocument).data!.relationships?.followers?.links, { related: "/users/1/followers" });
                    assert.deepStrictEqual((unavailable.body as UserDocument).data!.relationships?.followers?.links, { related: null });
                }));
        });
    });
});

describe("#document-member-names", () => {
    /** {@link JsonApi.JsonApiMemberName} */
    describe("JsonApiMemberName", () => {
        it.each(["user", "User2", "blog-post", "blog_post", "blog post", "café", "日本"])("accepts %j", (type) => {
            assert.doesNotThrow(makeRegistry({ [type]: { model } }));
        });

        it.each(["", "-user", "user-", "_user", "user_", " user", "user ", "user!", "us/er"])("rejects %j", (type) => {
            assert.throws(makeRegistry({ [type]: { model } }), /Invalid JSON:API resource type/);
        });
    });

    /** {@link JsonApi.JsonApiBehaviour.MemberNames} */
    describe("JsonApiBehaviour.MemberNames", () => {
        it("rejects an invalid resource type", () => {
            assert.throws(makeRegistry({ "user!": { model } }), /Invalid JSON:API resource type/);
        });

        it("rejects an invalid attribute name", () => {
            assert.throws(makeRegistry({ user: { model: Schema.Struct({ id: Schema.String, "first!name": Schema.String }) } }), /Invalid JSON:API field name/);
        });

        it("rejects an invalid relationship name", () => {
            assert.throws(makeRegistry({ user: { model } }, { user: (r) => ({ "-posts": r.many("user") }) }), /Invalid JSON:API field name/);
        });
    });
});
