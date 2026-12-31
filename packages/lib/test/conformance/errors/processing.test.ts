import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { jsonApi, request } from "../../utils";

const errorsOf = (body: unknown) => (body as { readonly errors: ReadonlyArray<{ readonly status?: string }> }).errors;

layer(Fixture.layer)((it) => {
    describe("#errors-processing", () => {
        /** {@link JsonApi.JsonApiBehaviour.MultipleErrors} */
        describe("JsonApiBehaviour.MultipleErrors", () => {
            it.effect.each([
                ["a body", request("POST", "/users", { body: { data: { type: "user", attributes: {} } } })],
                ["the query", request("GET", "/users?sort=bogus&include=bogus&page[size]=0")],
            ] as const)("reports the first problem of %s that fails to decode", ([, send]) =>
                Effect.gen(function* () {
                    const res = yield* send;
                    assert.strictEqual(res.status, 400);
                    assert.strictEqual(errorsOf(res.body).length, 1);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.MultipleErrorsStatus} */
        describe("JsonApiBehaviour.MultipleErrorsStatus", () => {
            it.effect.each([
                ["400", request("GET", "/users?sort=bogus&include=bogus")],
                ["403", request("POST", "/users", { body: { data: { type: "user", id: "client", attributes: { name: "Grace", email: "g@example.com" } } } })],
                ["404", request("GET", "/users/unknown")],
                ["406", request("GET", "/users", { headers: { accept: `${jsonApi}; version=1` } })],
                ["409", request("PATCH", "/users/1", { body: { data: { type: "user", id: "2" } } })],
                ["415", request("POST", "/users", { headers: { "content-type": "application/json" }, body: { data: {} } })],
            ] as const)("responds %s with one error of that status", ([status, send]) =>
                Effect.gen(function* () {
                    const res = yield* send;
                    assert.strictEqual(String(res.status), status);
                    assert.deepStrictEqual(errorsOf(res.body).map((error) => error.status), [status]);
                }));
        });
    });
});
