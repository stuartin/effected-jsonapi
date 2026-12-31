/**
 * {@link QueryParameters.toSchema} for each combination of options, and the
 * other `QueryParameters` utilities. What a server does with a query is in
 * the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Exit, Schema } from "effect";
import { registry } from "../test/fixture/registry";
import * as Pagination from "./Pagination";
import * as QueryParameters from "./QueryParameters";

const decode = (options: QueryParameters.Options, input: Record<string, string>, type = "user") =>
    Schema.decodeUnknownExit(QueryParameters.toSchema(registry.definitions, type, options) as Schema.Codec<unknown, unknown>)(input);

const decoded = (options: QueryParameters.Options, input: Record<string, string>, type?: string) => {
    const exit = decode(options, input, type);
    assert.isTrue(Exit.isSuccess(exit), String(exit));
    return (exit as Exit.Success<unknown>).value;
};

const rejects = (options: QueryParameters.Options, input: Record<string, string>, type?: string) =>
    assert.isTrue(Exit.isFailure(decode(options, input, type)), JSON.stringify(input));

describe("QueryParameters.toSchema", () => {
    it.each([
        ["include", { include: "posts" }],
        ["fields", { "fields[user]": "name" }],
        ["sort", { sort: "name" }],
        ["filter", { "filter[name]": "Ada" }],
        ["page", { "page[number]": "1" }],
    ])("rejects %s when it isn't set", (_, input) => {
        rejects({}, input);
    });

    it("follows one relationship with include: true", () => {
        assert.deepStrictEqual(decoded({ include: true }, { include: "posts" }), { include: { posts: true } });
        rejects({ include: true }, { include: "posts.author" });
    });

    it("follows relationships up to depth", () => {
        assert.deepStrictEqual(decoded({ include: { depth: 2 } }, { include: "posts.author" }), { include: { posts: { author: true } } });
        rejects({ include: { depth: 2 } }, { include: "posts.author.posts" });
    });

    it("accepts fields for the resource, and for each type it can include", () => {
        assert.deepStrictEqual(decoded({ fields: true }, { "fields[user]": "name,posts" }), { fields: { user: ["name", "posts"] } });
        rejects({ fields: true }, { "fields[post]": "title" });
        assert.deepStrictEqual(decoded({ include: true, fields: true }, { "fields[post]": "title" }), { fields: { post: ["title"] } });
    });

    it("sorts by attributes only", () => {
        assert.deepStrictEqual(decoded({ sort: true }, { sort: "-name" }), { sort: [{ field: "name", direction: "desc" }] });
        rejects({ sort: true }, { sort: "posts" });
    });

    it("filters by attributes with filter: true, and through relationships up to depth", () => {
        assert.deepStrictEqual(decoded({ filter: true }, { "filter[name]": "Ada" }), { filter: { name: "Ada" } });
        rejects({ filter: true }, { "filter[posts.title]": "Hello" });
        assert.deepStrictEqual(decoded({ filter: { depth: 2 } }, { "filter[posts.title]": "Hello" }), { filter: { posts: { title: "Hello" } } });
    });

    it("leaves page out when none is sent", () => {
        assert.deepStrictEqual(decoded({ page: true }, {}), {});
        assert.deepStrictEqual(decoded({ page: { strategy: Pagination.CursorStrategy() } }, {}), {});
    });

    it("decodes include into a tree whose paths end in true", () => {
        assert.deepStrictEqual(
            decoded({ include: { depth: 2 } }, { include: "friends,posts,posts.author,posts.editor" }),
            { include: { friends: true, posts: { author: true, editor: true } } },
        );
    });
});

describe("QueryParameters.make", () => {
    it.each([0, 5, 1.5])("throws on depth %s", (depth) => {
        assert.throws(() => QueryParameters.make({ include: { depth } } as never), /include depth/);
        assert.throws(() => QueryParameters.make({ filter: { depth } } as never), /filter depth/);
    });
});

describe("QueryParameters.toPageStrategy", () => {
    it("is undefined without page, the default strategy with page: true, or the given strategy", () => {
        const strategy = Pagination.CursorStrategy();
        assert.isUndefined(QueryParameters.toPageStrategy({}));
        assert.strictEqual(QueryParameters.toPageStrategy({ page: true }), Pagination.defaultStrategy);
        assert.strictEqual(QueryParameters.toPageStrategy({ page: { strategy } }), strategy);
    });
});

describe("QueryParameters.toDocumentOptions", () => {
    it("keeps include and fields only", () => {
        assert.deepStrictEqual(
            QueryParameters.toDocumentOptions({ include: true, fields: true, sort: true, filter: true, page: true }),
            { include: true, fields: true },
        );
    });
});

describe("QueryParameters.hasInclude", () => {
    it("is true when every segment of the path is included", () => {
        const query: { readonly include?: { readonly posts?: true | { readonly author?: true } } } = { include: { posts: true } };
        assert.isTrue(QueryParameters.hasInclude(query, "posts"));
        assert.isFalse(QueryParameters.hasInclude(query, "posts.author"));
        assert.isFalse(QueryParameters.hasInclude({}, "posts" as never));
    });
});
