import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { request } from "../../utils";

layer(Fixture.layer)((it) => {
    describe("#crud-deleting-responses", () => {
        /** {@link JsonApi.JsonApiBehaviour.DeleteResponses} */
        describe("JsonApiBehaviour.DeleteResponses", () => {
            it.effect("responds 204 without a body, and the resource is gone", () =>
                Effect.gen(function* () {
                    const res = yield* request("DELETE", "/users/3");
                    assert.strictEqual(res.status, 204);
                    assert.isUndefined(res.body);
                    assert.strictEqual((yield* request("GET", "/users/3")).status, 404);
                }));
        });
    });

    describe("#crud-deleting-responses-404", () => {
        /** {@link JsonApi.JsonApiBehaviour.DeleteNotFound} */
        describe("JsonApiBehaviour.DeleteNotFound", () => {
            it.effect("responds 404 to a delete of a resource that doesn't exist", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* request("DELETE", "/users/unknown")).status, 404);
                }));
        });
    });
});
