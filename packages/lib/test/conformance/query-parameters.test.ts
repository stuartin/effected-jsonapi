import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../src/JsonApi";
import * as Fixture from "../fixture/layer";
import { registry } from "../fixture/registry";
import { idsOf, request, sourceOf } from "../utils";

const { user } = registry.resources;

const users = (query: string) => request("GET", `/users?${query}`, { schema: user.DocumentCollection });

const rejects = (path: string, parameter: string) =>
    Effect.gen(function* () {
        const res = yield* request("GET", path);
        assert.strictEqual(res.status, 400);
        assert.deepStrictEqual(sourceOf(res.body), { parameter });
    });

layer(Fixture.layer)((it) => {
    describe("#query-parameters", () => {
        /** {@link JsonApi.JsonApiQuery} */
        describe("JsonApiQuery", () => {
            it.effect("accepts a request without query parameters", () =>
                Effect.gen(function* () {
                    assert.strictEqual((yield* request("GET", "/users", { schema: user.DocumentCollection })).status, 200);
                }));

            it.effect("accepts every parameter together", () =>
                Effect.gen(function* () {
                    const res = yield* users("include=posts&fields[user]=name,posts&sort=-name&filter[email]=ada@example.com&page[size]=1");
                    assert.deepStrictEqual(idsOf(res.body), ["1"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.UnknownQueryParameters} */
        describe("JsonApiBehaviour.UnknownQueryParameters", () => {
            it.effect.each([
                ["an implementation-specific parameter", "/users?searchTerm=ada", "searchTerm"],
                ["an unknown member of a family", "/users?page[offset]=1", "page[offset]"],
                ["a family the resource doesn't accept", "/users/1?page[size]=1", "page[size]"],
            ] as const)("rejects %s with 400", ([, path, parameter]) => rejects(path, parameter));
        });
    });

    describe("#query-parameters-families", () => {
        /** {@link JsonApi.JsonApiQuery} */
        describe("JsonApiQuery", () => {
            it.effect("reads each member of a family as its own parameter", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(idsOf((yield* users("page[size]=1&page[number]=3")).body), ["3"]);
                }));
        });

        /** {@link JsonApi.JsonApiQueryKey} */
        describe("JsonApiQueryKey", () => {
            it.effect.each([
                ["/users?sort=bogus", "sort"],
                ["/users?page[size]=abc", "page[size]"],
                ["/users?fields[post]=bogus", "fields[post]"],
                ["/users?filter[posts.title]=1&filter[bogus]=1", "filter[bogus]"],
            ] as const)("names the wire key of the invalid parameter in %s", ([path, parameter]) => rejects(path, parameter));
        });

        /** {@link JsonApi.JsonApiQueryFields} */
        describe("JsonApiQueryFields", () => {
            it.effect("applies a member for each type", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users/1?include=posts&fields[user]=email&fields[post]=title", { schema: user.Document });
                    const body = res.body as typeof user.Document.Type;
                    assert.deepStrictEqual(body.data!.attributes, { email: "ada@example.com" });
                    assert.deepStrictEqual(body.included?.[0]?.attributes, { title: "Notes on the Analytical Engine" });
                }));
        });

        /** {@link JsonApi.JsonApiQueryFilter} */
        describe("JsonApiQueryFilter", () => {
            it.effect("matches every member", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(idsOf((yield* users("filter[name]=Alan%20Turing&filter[email]=alan@example.com")).body), ["2"]);
                    assert.deepStrictEqual(idsOf((yield* users("filter[name]=Alan%20Turing&filter[email]=ada@example.com")).body), []);
                }));
        });

        /** {@link JsonApi.JsonApiQueryPage} */
        describe("JsonApiQueryPage", () => {
            it.effect("defaults a member that isn't sent", () =>
                Effect.gen(function* () {
                    const res = yield* users("page[number]=2");
                    assert.deepStrictEqual((res.body as typeof user.DocumentCollection.Type).meta.page, {
                        currPage: 2,
                        nextPage: null,
                        pageSize: 10,
                        prevPage: 1,
                        total: 3,
                    });
                }));
        });
    });
});
