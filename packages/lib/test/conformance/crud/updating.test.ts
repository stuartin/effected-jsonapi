import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request, sourceOf } from "../../utils";

const { user, post } = registry.resources;

type UserDocument = typeof user.Document.Type;
type PostDocument = typeof post.Document.Type;

const updateUser = (id: string, data: object) =>
    request("PATCH", `/users/${id}`, { body: { data: { type: "user", id, ...data } }, schema: user.Document });
const updatePost = (id: string, data: object) =>
    request("PATCH", `/posts/${id}`, { body: { data: { type: "post", id, ...data } }, schema: post.Document });

const getUser = (id: string) => Effect.map(request("GET", `/users/${id}`, { schema: user.Document }), (res) => (res.body as UserDocument).data!);
const getPost = (id: string) => Effect.map(request("GET", `/posts/${id}`, { schema: post.Document }), (res) => (res.body as PostDocument).data!);

const assertError = (res: { readonly status: number; readonly body: unknown }, status: number, pointer: string) => {
    assert.strictEqual(res.status, status);
    assert.deepStrictEqual(sourceOf(res.body), { pointer });
};

layer(Fixture.layer)((it) => {
    describe("#crud-updating", () => {
        /** {@link JsonApi.JsonApiUpdateResourceObject} */
        describe("JsonApiUpdateResourceObject", () => {
            it.effect("updates a resource from its type, id and attributes", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* updateUser("1", { attributes: { name: "Augusta Ada King" } })).status, 200);
                    assert.strictEqual((yield* getUser("1")).attributes?.name, "Augusta Ada King");
                }));

            it.effect("accepts meta", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* updateUser("1", { meta: { reason: "rename" } })).status, 200);
                }));

            it.effect("rejects an update without id with 400 at /data/id", () =>
                Effect.gen(function* () {
                    assertError(yield* request("PATCH", "/users/1", { body: { data: { type: "user" } } }), 400, "/data/id");
                }));
        });
    });

    describe("#crud-updating-resource-attributes", () => {
        /** {@link JsonApi.JsonApiBehaviour.PartialUpdate} */
        describe("JsonApiBehaviour.PartialUpdate", () => {
            it.effect("keeps the attributes an update doesn't send", () =>
                Effect.gen(function* () {
                    yield* updateUser("2", { attributes: { name: "Alan Mathison Turing" } });
                    assert.deepStrictEqual((yield* getUser("2")).attributes, { name: "Alan Mathison Turing", email: "alan@example.com" });
                }));

            it.effect("keeps the relationships an update doesn't send", () =>
                Effect.gen(function* () {
                    yield* updatePost("3", { attributes: { title: "Computing Machinery" } });
                    assert.deepStrictEqual((yield* getPost("3")).relationships?.author?.data, { type: "user", id: "2" });
                }));

            it.effect("keeps the attributes when an update sends only relationships", () =>
                Effect.gen(function* () {
                    yield* updatePost("3", { relationships: { author: { data: { type: "user", id: "2" } } } });
                    assert.strictEqual((yield* getPost("3")).attributes?.title, "Computing Machinery");
                }));
        });
    });

    describe("#crud-updating-resource-relationships", () => {
        /** {@link JsonApi.JsonApiBehaviour.UpdateRelationships} */
        describe("JsonApiBehaviour.UpdateRelationships", () => {
            it.effect("replaces a relationship with its data", () =>
                Effect.gen(function* () {
                    yield* updatePost("2", { relationships: { author: { data: { type: "user", id: "1" } } } });
                    assert.deepStrictEqual((yield* getPost("2")).relationships?.author?.data, { type: "user", id: "1" });
                }));

            it.effect("rejects a relationship without data with 400", () =>
                Effect.gen(function* () {
                    assertError(yield* updatePost("2", { relationships: { author: {} } }), 400, "/data/relationships/author/data");
                }));

            it.effect("empties a to-one with data: null, and a to-many with data: []", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* updatePost("1", { relationships: { editor: { data: null } } })).status, 200);
                    assert.strictEqual((yield* updateUser("1", { relationships: { friends: { data: [] } } })).status, 200);
                    assert.isNull((yield* getPost("1")).relationships?.editor?.data);
                    assert.deepStrictEqual((yield* getUser("1")).relationships?.friends?.data, []);
                }));

            it.effect("rejects data: null for a required to-one with 400", () =>
                Effect.gen(function* () {
                    assertError(yield* updatePost("2", { relationships: { author: { data: null } } }), 400, "/data/relationships/author/data");
                }));

            it.effect("rejects a to-one sent as an array with 400", () =>
                Effect.gen(function* () {
                    assertError(yield* updatePost("2", { relationships: { editor: { data: [] } } }), 400, "/data/relationships/editor/data");
                }));
        });
    });

    describe("#crud-updating-responses", () => {
        /** {@link JsonApi.JsonApiBehaviour.UpdateResponses} */
        describe("JsonApiBehaviour.UpdateResponses", () => {
            it.effect("responds 200 with the updated resource", () =>
                Effect.gen(function* () {
                    const res = yield* updateUser("1", { attributes: { email: "ada@lovelace.example" } });
                    assert.strictEqual(res.status, 200);
                    assert.strictEqual((res.body as UserDocument).data!.attributes?.email, "ada@lovelace.example");
                }));
        });
    });

    describe("#crud-updating-responses-403", () => {
        /** {@link JsonApi.JsonApiBehaviour.UnsupportedRequest} */
        describe("JsonApiBehaviour.UnsupportedRequest", () => {
            it.effect("rejects replacing a to-many the server doesn't allow with 403", () =>
                Effect.gen(function* () {
                    assertError(yield* updateUser("1", { relationships: { posts: { data: [] } } }), 403, "/data/relationships/posts");
                }));
        });
    });

    describe("#crud-updating-responses-404", () => {
        /** {@link JsonApi.JsonApiBehaviour.UpdateNotFound} */
        describe("JsonApiBehaviour.UpdateNotFound", () => {
            it.effect("responds 404 to an update of a resource that doesn't exist", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* updateUser("unknown", { attributes: { name: "Nobody" } })).status, 404);
                }));
        });
    });

    describe("#crud-updating-responses-409", () => {
        /** {@link JsonApi.JsonApiBehaviour.UpdateConflict} */
        describe("JsonApiBehaviour.UpdateConflict", () => {
            it.effect("rejects another resource type with 409", () =>
                Effect.gen(function* () {
                    assertError(yield* updateUser("1", { type: "post" }), 409, "/data/type");
                }));

            it.effect("rejects another resource's id with 409", () =>
                Effect.gen(function* () {
                    assertError(yield* updateUser("1", { id: "2" }), 409, "/data/id");
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.ConstraintConflict} */
        describe("JsonApiBehaviour.ConstraintConflict", () => {
            it.effect("rejects an update that breaks a unique attribute with 409", () =>
                Effect.gen(function* () {
                    assertError(yield* updateUser("3", { attributes: { email: "alan@example.com" } }), 409, "/data/attributes/email");
                }));
        });
    });
});

describe("#crud-updating-responses-409", () => {
    /** {@link JsonApi.JsonApiBehaviour.UpdateConflict} */
    describe("JsonApiBehaviour.UpdateConflict", () => {
        layer(Fixture.make({ errorDocument: false }))("without ErrorDocument", (it) => {
            it.effect("rejects another resource type with 400", () =>
                Effect.gen(function* () {
                    const res = yield* updateUser("1", { type: "post" });
                    assert.strictEqual(res.status, 400);
                }));
        });
    });
});
