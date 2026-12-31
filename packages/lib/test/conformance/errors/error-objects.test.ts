import { assert, describe, it, layer } from "@effect/vitest";
import { Effect } from "effect";
// A value import, for `toPointer`'s escaping, which no request can reach.
import * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { jsonApi, request, sourceOf } from "../../utils";

interface ErrorObject {
    readonly status?: string;
    readonly title?: string;
    readonly code?: string;
    readonly detail?: string;
    readonly links?: unknown;
}

const errorOf = (body: unknown) => (body as { readonly errors: ReadonlyArray<ErrorObject> }).errors[0]!;

const createUser = (data: object) =>
    request("POST", "/users", { body: { data: { type: "user", attributes: { name: "Grace", email: "grace@example.com" }, ...data } } });

layer(Fixture.layer)((it) => {
    describe("#error-objects", () => {
        /** {@link JsonApi.JsonApiErrorObject} */
        describe("JsonApiErrorObject", () => {
            it.effect("sends the status as a string, and a title", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/unknown");
                    const error = errorOf(res.body);
                    assert.strictEqual(error.status, "404");
                    assert.isNotEmpty(error.title);
                }));

            it.effect("sends the members a handler sets", () =>
                Effect.gen(function* () {
                    const error = errorOf((yield* createUser({ id: "client" })).body);
                    assert.strictEqual(error.code, "client-id-unsupported");
                    assert.strictEqual(error.detail, "Users don't take a client-generated id.");
                }));

            it.effect("sends no detail for a request that fails to decode", () =>
                Effect.gen(function* () {
                    assert.isUndefined(errorOf((yield* request("GET", "/users?sort=bogus")).body).detail);
                }));
        });

        /** {@link JsonApi.JsonApiErrorSource} */
        describe("JsonApiErrorSource", () => {
            it.effect.each([
                ["a body", createUser({ attributes: { name: "Grace" } }), { pointer: "/data/attributes/email" }],
                ["a query parameter", request("GET", "/users?sort=bogus"), { parameter: "sort" }],
                ["a header", request("GET", "/users", { headers: { accept: `${jsonApi}; version=1` } }), { header: "Accept" }],
            ] as const)("names exactly one source for %s", ([, send, source]) =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(sourceOf((yield* send).body), source);
                }));
        });

        /** {@link JsonApi.toPointer} */
        describe("toPointer", () => {
            it.effect("points through array indexes in the body", () =>
                Effect.gen(function* () {
                    const res = yield* request("PATCH", "/users/1", {
                        body: { data: { type: "user", id: "1", relationships: { posts: { data: [{ type: "user", id: "1" }] } } } },
                    });
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { pointer: "/data/relationships/posts/data/0/type" });
                }));

            it("escapes ~ and / as RFC 6901 requires", () => {
                assert.strictEqual(JsonApi.toPointer(["meta", "a/b", "c~d", 0]), "/meta/a~1b/c~0d/0");
            });
        });

        /** {@link JsonApi.JsonApiErrorLinks} */
        describe("JsonApiErrorLinks", () => {
            it.effect("sends the links a handler sets", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(errorOf((yield* createUser({ id: "client" })).body).links, { about: "/docs/errors/client-id-unsupported" });
                }));
        });
    });
});

describe("#error-objects", () => {
    /** {@link JsonApi.JsonApiErrorObject} */
    describe("JsonApiErrorObject", () => {
        layer(Fixture.make({ includeDetails: true }))("with includeDetails", (it) => {
            it.effect("sends the decoding issue as detail", () =>
                Effect.gen(function* () {
                    assert.isNotEmpty(errorOf((yield* request("GET", "/users?sort=bogus")).body).detail);
                }));
        });
    });
});
