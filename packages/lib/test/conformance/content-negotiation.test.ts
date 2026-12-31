import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../src/JsonApi";
import * as Fixture from "../fixture/layer";
import { registry } from "../fixture/registry";
import { jsonApi, request, sourceOf } from "../utils";

const { user } = registry.resources;

const create = (contentType: string) =>
    request("POST", "/users", {
        headers: { "content-type": contentType },
        body: { data: { type: "user", attributes: { name: "Grace Hopper", email: "grace@example.com" } } },
        schema: user.Document,
    });

const get = (accept: string) => request("GET", "/users/1", { headers: { accept }, schema: user.Document });

const assertSource = (body: unknown, header: string) => assert.deepStrictEqual(sourceOf(body), { header });

describe("#content-negotiation", () => {
    /** {@link JsonApi.JsonApiBehaviour.MediaType} */
    describe("JsonApiBehaviour.MediaType", () => {
        layer(Fixture.layer)((it) => {
            it.effect("responds with the JSON:API media type", () =>
                Effect.gen(function* () {
                    const res = yield* get(jsonApi);
                    assert.strictEqual(res.status, 200);
                    assert.strictEqual(res.headers.get("content-type"), jsonApi);
                }));

            it.effect("responds to an error with the JSON:API media type", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/unknown");
                    assert.strictEqual(res.status, 404);
                    assert.strictEqual(res.headers.get("content-type"), jsonApi);
                }));

            it.effect("accepts a body sent as the JSON:API media type", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* create(jsonApi)).status, 201);
                }));

            it.effect("rejects a body sent as application/json with 415", () =>
                Effect.gen(function* () {
                    const res = yield* create("application/json");
                    assert.strictEqual(res.status, 415);
                    assertSource(res.body, "Content-Type");
                }));
        });

        layer(Fixture.make({ acceptJson: true }))("with layerAcceptJson", (it) => {
            it.effect("accepts a body sent as application/json", () =>
                Effect.gen(function* () {
                    const res = yield* create("application/json");
                    assert.strictEqual(res.status, 201);
                    assert.strictEqual(res.headers.get("content-type"), jsonApi);
                }));
        });
    });
});

describe("#content-negotiation-servers", () => {
    /** {@link JsonApi.JsonApiBehaviour.UnsupportedMediaTypeParameters} */
    describe("JsonApiBehaviour.UnsupportedMediaTypeParameters", () => {
        layer(Fixture.layer)((it) => {
            it.effect.each([`${jsonApi}; version=1`, `${jsonApi}; ext="https://example.com/ext"`, `${jsonApi}; charset=utf-8`])(
                "rejects Content-Type %s with 415",
                (contentType) =>
                    Effect.gen(function* () {
                        const res = yield* create(contentType);
                        assert.strictEqual(res.status, 415);
                        assertSource(res.body, "Content-Type");
                    }),
            );

            it.effect("accepts a profile parameter", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* create(`${jsonApi}; profile="https://example.com/profile"`)).status, 201);
                }));
        });

        layer(Fixture.make({ allowCharset: true }))("with allowCharset", (it) => {
            it.effect("accepts a charset parameter", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* create(`${jsonApi}; charset=utf-8`)).status, 201);
                }));
        });
    });

    /** {@link JsonApi.JsonApiBehaviour.NotAcceptable} */
    describe("JsonApiBehaviour.NotAcceptable", () => {
        layer(Fixture.layer)((it) => {
            it.effect.each([
                `${jsonApi}; version=1`,
                `${jsonApi}; ext="https://example.com/ext"`,
                `${jsonApi}; charset=utf-8`,
                // Every JSON:API instance is modified, whatever else is listed.
                `${jsonApi}; version=1, application/json`,
            ])(
                "rejects Accept %s with 406",
                (accept) =>
                    Effect.gen(function* () {
                        const res = yield* get(accept);
                        assert.strictEqual(res.status, 406);
                        assertSource(res.body, "Accept");
                    }),
            );

            it.effect.each([
                `${jsonApi}; profile="https://example.com/profile"`,
                `${jsonApi}; version=1, ${jsonApi}`,
                "application/json",
            ])("accepts Accept %s", (accept) =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* get(accept)).status, 200);
                }));
        });

        layer(Fixture.make({ allowCharset: true }))("with allowCharset", (it) => {
            it.effect("accepts a charset parameter", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* get(`${jsonApi}; charset=utf-8`)).status, 200);
                }));
        });
    });
});
