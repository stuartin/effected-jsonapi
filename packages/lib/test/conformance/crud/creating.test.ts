import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

type UserDocument = typeof user.Document.Type;
type PostDocument = typeof post.Document.Type;

const createUser = (data: object) =>
    request("POST", "/users", { body: { data: { type: "user", attributes: { name: "Grace", email: "grace@example.com" }, ...data } }, schema: user.Document });

const createPost = (data: object, authorId = "1") =>
    request("POST", "/posts", {
        body: {
            data: {
                type: "post",
                attributes: { title: "Notes", authorId },
                relationships: { author: { data: { type: "user", id: authorId } } },
                ...data,
            },
        },
        schema: post.Document,
    });

const assertError = (res: { readonly status: number; readonly body: unknown }, status: number, pointer: string) => {
    assert.strictEqual(res.status, status);
    assert.deepStrictEqual(sourceOf(res.body), { pointer });
};

layer(Fixture.layer)((it) => {
    describe("#crud-creating", () => {
        /** {@link JsonApi.JsonApiCreateResourceObject} */
        describe("JsonApiCreateResourceObject", () => {
            it.effect("creates a resource from its attributes", () =>
                Effect.gen(function* () {
                    const res = yield* createUser({});
                    assert.strictEqual(res.status, 201);
                    assert.deepStrictEqual((res.body as UserDocument).data!.attributes, { name: "Grace", email: "grace@example.com" });
                }));

            it.effect("accepts meta", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* createUser({ meta: { source: "import" } })).status, 201);
                }));

            it.effect("ignores links, which only a server sends", () =>
                Effect.gen(function* () {
                    const res = yield* createUser({ links: { self: "/elsewhere" } });
                    assert.strictEqual(res.status, 201);
                    assert.notStrictEqual((res.body as UserDocument).data!.links.self, "/elsewhere");
                }));

            it.effect("rejects a missing required attribute with 400 at its pointer", () =>
                Effect.gen(function* () {
                    assertError(yield* createUser({ attributes: { name: "Grace" } }), 400, "/data/attributes/email");
                }));

            it.effect("rejects a missing required relationship with 400 at its pointer", () =>
                Effect.gen(function* () {
                    assertError(yield* createPost({ relationships: undefined }), 400, "/data/relationships");
                }));

            it.effect("rejects data: null for a required to-one with 400 at its pointer", () =>
                Effect.gen(function* () {
                    assertError(yield* createPost({ relationships: { author: { data: null } } }), 400, "/data/relationships/author/data");
                }));
        });
    });

    describe("#crud-creating-client-ids", () => {
        /** {@link JsonApi.JsonApiCreateResourceObject} */
        describe("JsonApiCreateResourceObject", () => {
            it.effect("creates a resource with a client-generated id", () =>
                Effect.gen(function* () {
                    const res = yield* createPost({ id: "client-1" });
                    assert.strictEqual((res.body as PostDocument).data!.id, "client-1");
                    assert.strictEqual((yield* request("GET", "/posts/client-1", { schema: post.Document })).status, 200);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.UnsupportedClientId} */
        describe("JsonApiBehaviour.UnsupportedClientId", () => {
            it.effect("rejects an unsupported client-generated id with 403", () =>
                Effect.gen(function* () {
                    assertError(yield* createUser({ id: "client-2" }), 403, "/data/id");
                    assert.strictEqual((yield* request("GET", "/users/client-2")).status, 404);
                }));
        });
    });

    describe("#crud-creating-responses", () => {
        /** {@link JsonApi.JsonApiBehaviour.CreateResponses} */
        describe("JsonApiBehaviour.CreateResponses", () => {
            it.effect("responds 201 with the resource and the id the server assigned", () =>
                Effect.gen(function* () {
                    const res = yield* createUser({});
                    const { id, links } = (res.body as UserDocument).data!;
                    assert.strictEqual(res.status, 201);
                    assert.isNotEmpty(id);
                    assert.strictEqual((yield* request("GET", links.self as string, { schema: user.Document })).status, 200);
                }));
        });
    });

    describe("#crud-creating-responses-201", () => {
        /** {@link JsonApi.JsonApiBehaviour.CreatedLocation} */
        describe("JsonApiBehaviour.CreatedLocation", () => {
            it.effect("sends a Location header equal to the resource's self link", () =>
                Effect.gen(function* () {
                    const res = yield* createPost({});
                    assert.strictEqual(res.headers.get("location"), (res.body as PostDocument).data!.links.self);
                }));
        });
    });

    describe("#crud-creating-responses-202", () => {
        /** {@link JsonApi.JsonApiBehaviour.Accepted} */
        describe("JsonApiBehaviour.Accepted", () => {
            it.effect("responds 202 to a request accepted but not yet processed", () =>
                Effect.gen(function* () {
                    const res = yield* request("DELETE", "/posts/3");
                    assert.strictEqual(res.status, 202);
                    // Queued: the post is still there.
                    assert.strictEqual((yield* request("GET", "/posts/3", { schema: post.Document })).status, 200);
                }));
        });
    });

    describe("#crud-creating-responses-404", () => {
        /** {@link JsonApi.JsonApiBehaviour.RelatedResourceNotFound} */
        describe("JsonApiBehaviour.RelatedResourceNotFound", () => {
            it.effect("responds 404 at the identifier of a related resource that doesn't exist", () =>
                Effect.gen(function* () {
                    assertError(yield* createPost({}, "unknown"), 404, "/data/relationships/author/data");
                    const update = yield* request("PATCH", "/posts/2", {
                        body: { data: { type: "post", id: "2", relationships: { author: { data: { type: "user", id: "unknown" } } } } },
                    });
                    assertError(update, 404, "/data/relationships/author/data");
                }));
        });
    });

    describe("#crud-creating-responses-409", () => {
        /** {@link JsonApi.JsonApiBehaviour.ClientIdConflict} */
        describe("JsonApiBehaviour.ClientIdConflict", () => {
            it.effect("rejects a client-generated id that exists with 409", () =>
                Effect.gen(function* () {
                    assertError(yield* createPost({ id: "1" }), 409, "/data/id");
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.CreateConflict} */
        describe("JsonApiBehaviour.CreateConflict", () => {
            it.effect("rejects another resource type with 409", () =>
                Effect.gen(function* () {
                    assertError(yield* createUser({ type: "post" }), 409, "/data/type");
                }));
        });
    });
});

describe("#crud-creating-responses-409", () => {
    /** {@link JsonApi.JsonApiBehaviour.CreateConflict} */
    describe("JsonApiBehaviour.CreateConflict", () => {
        layer(Fixture.make({ errorDocument: false }))("without ErrorDocument", (it) => {
            it.effect("rejects another resource type with 400", () =>
                Effect.gen(function* () {
                    const res = yield* createUser({ type: "post" });
                    assert.strictEqual(res.status, 400);
                }));
        });
    });
});
