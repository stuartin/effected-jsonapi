import { assert, describe, layer } from "@effect/vitest";
import { Effect, type Schema } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { idsOf, request, sourceOf, type Result } from "../../utils";

const { user, post } = registry.resources;

type Links = { readonly [name: string]: string | null };

const users = (query: string) => request("GET", `/users?${query}`, { schema: user.DocumentCollection });
const posts = (query: string) => request("GET", `/posts?${query}`, { schema: post.DocumentCollection });
const linksOf = (body: unknown) => (body as { readonly links: Links }).links;

// The ids of every page, following `next` from `path`.
const crawl = (path: string, schema: Schema.Top) =>
    Effect.gen(function* () {
        const ids: Array<string> = [];
        let next: string | null = path;
        while (next !== null) {
            const res: Result = yield* request("GET", next, { schema });
            ids.push(...idsOf(res.body));
            next = linksOf(res.body).next ?? null;
        }
        return ids;
    });

layer(Fixture.layer)((it) => {
    describe("#fetching-pagination", () => {
        /** {@link JsonApi.JsonApiQueryPage} */
        describe("JsonApiQueryPage", () => {
            it.effect("sends the page its members ask for", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(idsOf((yield* users("page[number]=2&page[size]=2")).body), ["3"]);
                    assert.deepStrictEqual(idsOf((yield* posts("page[cursor]=2&page[size]=2")).body), ["3"]);
                }));

            it.effect.each([
                ["page[size]=0", "page[size]"],
                ["page[size]=101", "page[size]"],
                ["page[size]=abc", "page[size]"],
                ["page[number]=0", "page[number]"],
            ])("rejects %s with 400", ([query, parameter]) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", `/users?${query}`);
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { parameter });
                }));
        });

        /** {@link JsonApi.JsonApiPaginationLinks} */
        describe("JsonApiPaginationLinks", () => {
            it.effect("links to the pages beside this one", () =>
                Effect.gen(function* () {
                    const links = linksOf((yield* users("page[number]=2&page[size]=1")).body);
                    assert.deepStrictEqual(idsOf((yield* request("GET", links.first!, { schema: user.DocumentCollection })).body), ["1"]);
                    assert.deepStrictEqual(idsOf((yield* request("GET", links.prev!, { schema: user.DocumentCollection })).body), ["1"]);
                    assert.deepStrictEqual(idsOf((yield* request("GET", links.next!, { schema: user.DocumentCollection })).body), ["3"]);
                    assert.deepStrictEqual(idsOf((yield* request("GET", links.last!, { schema: user.DocumentCollection })).body), ["3"]);
                }));
        });

        /** {@link JsonApi.JsonApiPaginationLinkName} */
        describe("JsonApiPaginationLinkName", () => {
            it.effect("sends first, last, prev and next after the document links", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(Object.keys(linksOf((yield* posts("")).body)), ["self", "first", "last", "prev", "next"]);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.PaginationLinks} */
        describe("JsonApiBehaviour.PaginationLinks", () => {
            it.effect("sends prev as null on the first page, and next as null on the last", () =>
                Effect.gen(function* () {
                    assert.isNull(linksOf((yield* users("page[number]=1&page[size]=2")).body).prev);
                    assert.isNull(linksOf((yield* users("page[number]=2&page[size]=2")).body).next);
                }));

            it.effect("sends last as null with cursors, which can't jump to the end", () =>
                Effect.gen(function* () {
                    assert.isNull(linksOf((yield* posts("page[size]=1")).body).last);
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.PaginationOrder} */
        describe("JsonApiBehaviour.PaginationOrder", () => {
            it.effect("pages through the collection in its sort order", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(yield* crawl("/users?sort=-name&page[size]=1", user.DocumentCollection), ["3", "2", "1"]);
                    assert.deepStrictEqual(yield* crawl("/posts?sort=title&page[size]=1", post.DocumentCollection), ["3", "1", "2"]);
                }));
        });
    });
});
