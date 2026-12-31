import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { idsOf, request } from "../../utils";

const { post } = registry.resources;

const author = (id: string) => ({ author: { data: { type: "user", id } } });

layer(Fixture.layer)((it) => {
    describe("#crud", () => {
        /** {@link JsonApi.JsonApiBehaviour.AtomicRequests} */
        describe("JsonApiBehaviour.AtomicRequests", () => {
            it.effect("changes nothing when an update fails", () =>
                Effect.gen(function* () {
                    const res = yield* request("PATCH", "/posts/1", {
                        body: { data: { type: "post", id: "1", attributes: { title: "Changed" }, relationships: author("unknown") } },
                    });
                    assert.strictEqual(res.status, 404);
                    const after = yield* request("GET", "/posts/1", { schema: post.Document });
                    assert.strictEqual((after.body as typeof post.Document.Type).data!.attributes?.title, "Notes on the Analytical Engine");
                }));

            it.effect("creates nothing when a create fails", () =>
                Effect.gen(function* () {
                    const res = yield* request("POST", "/posts", {
                        body: { data: { type: "post", attributes: { title: "Orphan", authorId: "unknown" }, relationships: author("unknown") } },
                    });
                    assert.strictEqual(res.status, 404);
                    const after = yield* request("GET", "/posts?filter[title]=Orphan", { schema: post.DocumentCollection });
                    assert.deepStrictEqual(idsOf(after.body), []);
                }));
        });
    });
});
